# ============================================================
# api.py — FastAPI Application
# RondaDigital.ai Backend
# ============================================================
import os
# Fix for Python 3.14 C-extension metaclass compatibility in protobuf
os.environ["PROTOCOL_BUFFERS_PYTHON_IMPLEMENTATION"] = "python"

import json
import asyncio
from datetime import datetime, timezone, timedelta
from contextlib import asynccontextmanager
from typing import AsyncGenerator, Literal

import paho.mqtt.client as paho_mqtt
from bson import ObjectId
from bson.errors import InvalidId
from fastapi import FastAPI, HTTPException, Query, BackgroundTasks, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field
from pymongo.errors import DuplicateKeyError
from sse_starlette.sse import EventSourceResponse
from dotenv import load_dotenv

from db.mongo import get_db, init_collections, close_client
from mqtt_listener import (
    mqtt_listener_connected,
    start_mqtt_listener,
    subscribe_sse,
    unsubscribe_sse,
)
from services.gemini_service import (
    generate_predictive_insight,
    chat_with_context,
)
from services.fonnte_notifier import send_resolution_notification
from services.auth_service import (
    authenticate_user,
    create_access_token,
    validate_jwt_secret,
    verify_access_token,
)

load_dotenv()

MQTT_BROKER = os.getenv("MQTT_BROKER", "localhost")
MQTT_PORT   = int(os.getenv("MQTT_PORT", 1883))

# ── Shared paho publish client ────────────────────────────────
_publish_client: paho_mqtt.Client | None = None


# ============================================================
# Lifespan (startup / shutdown)
# ============================================================
@asynccontextmanager
async def lifespan(app: FastAPI):
    global _publish_client

    validate_jwt_secret()

    # 1. Init MongoDB collections
    await init_collections()
    await _load_active_config()

    # 2. Start MQTT listener in background thread
    loop = asyncio.get_event_loop()
    start_mqtt_listener(loop)

    # 3. Create a separate paho client just for publishing config
    _publish_client = paho_mqtt.Client(
        paho_mqtt.CallbackAPIVersion.VERSION2,
        client_id="rondadigital-api-publisher",
    )
    _publish_client.on_connect = _publish_config_on_connect
    try:
        _publish_client.connect_async(MQTT_BROKER, MQTT_PORT, keepalive=60)
        _publish_client.loop_start()
        print(f"[FastAPI] Publisher client initialized → background connecting to {MQTT_BROKER}:{MQTT_PORT}")
    except Exception as e:
        print(f"[FastAPI] ⚠️  MQTT publisher warning: {e}")

    yield  # ←── app runs here ───

    # Shutdown
    if _publish_client:
        _publish_client.loop_stop()
        _publish_client.disconnect()
    await close_client()
    print("[FastAPI] Shutdown complete")


# ============================================================
# App & CORS
# ============================================================
app = FastAPI(
    title="RondaDigital.ai API",
    version="1.0.0",
    description="IIoT Telemetry & AI Alerting Backend",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ============================================================
# Auth Endpoints — Enterprise JWT Authentication
# ============================================================
class LoginRequest(BaseModel):
    email:    str
    password: str


@app.post("/api/auth/login", summary="User authentication and JWT token issuance")
async def login(req: LoginRequest):
    user = authenticate_user(req.email, req.password)
    if not user:
        raise HTTPException(
            status_code=401,
            detail="Email atau kata sandi tidak valid. Periksa kembali kredensial Anda.",
        )
    
    token = create_access_token({"sub": user["email"], "name": user["name"], "role": user["role"]})
    return {
        "access_token": token,
        "token_type":   "bearer",
        "user":         user,
    }


def _authenticated_user(request: Request) -> dict:
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token autentikasi tidak ditemukan")

    payload = verify_access_token(auth_header.split(" ", 1)[1])
    if not payload:
        raise HTTPException(status_code=401, detail="Token tidak valid atau telah kedaluwarsa")
    return {
        "email": payload.get("sub", ""),
        "name": payload.get("name", ""),
        "role": payload.get("role", ""),
    }


def _actor_from_request(request: Request) -> dict:
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        payload = verify_access_token(auth_header.split(" ", 1)[1])
        if payload:
            return {
                "email": payload.get("sub", ""),
                "name": payload.get("name", ""),
            }
    return {"email": "system", "name": "System"}


@app.get("/api/auth/me", summary="Verify JWT token and return active user profile")
async def get_current_user(request: Request):
    user = _authenticated_user(request)
    return {
        "authenticated": True,
        "user": user,
    }


# ── BSON ObjectId serializer ─────────────────────────────────
def _serialize(doc: dict) -> dict:
    doc["_id"] = str(doc["_id"])
    for key, value in doc.items():
        if isinstance(value, datetime):
            doc[key] = value.isoformat()
    return doc


async def _record_activity(
    db,
    actor: dict,
    action: str,
    entity_type: str,
    entity_id: str,
    details: dict | None = None,
):
    await db["activity_logs"].insert_one({
        "timestamp": datetime.now(timezone.utc),
        "actor": actor,
        "action": action,
        "entity_type": entity_type,
        "entity_id": entity_id,
        "details": details or {},
    })


# ============================================================
# SSE — Live Data Stream
# ============================================================
@app.get("/api/stream", response_class=EventSourceResponse, summary="Server-Sent Events live telemetry")
async def stream(request: Request, device_id: str | None = Query(default=None)):
    _authenticated_user(request)

    async def event_generator() -> AsyncGenerator:
        queue = subscribe_sse()
        try:
            while True:
                if await request.is_disconnected():
                    break
                try:
                    data = await asyncio.wait_for(queue.get(), timeout=15.0)
                    if device_id and data.get("device_id") != device_id:
                        continue
                    yield {"data": json.dumps(data)}
                except asyncio.TimeoutError:
                    yield {"comment": "keepalive"}
        finally:
            unsubscribe_sse(queue)

    return EventSourceResponse(event_generator())


# ============================================================
# Telemetry — Historical Query
# ============================================================
@app.get("/api/telemetry", summary="Query historical telemetry")
async def get_telemetry(
    request: Request,
    device_id: str  = Query(default="esp32-zone1"),
    from_ts:   datetime | None = Query(default=None, alias="from"),
    to_ts:     datetime | None = Query(default=None, alias="to"),
    limit:     int  = Query(default=500, ge=1, le=5000),
):
    _authenticated_user(request)
    db    = get_db()
    query: dict = {"metadata.device_id": device_id}

    if from_ts or to_ts:
        ts_filter: dict = {}
        if from_ts:
            ts_filter["$gte"] = _as_utc(from_ts)
        if to_ts:
            ts_filter["$lte"] = _as_utc(to_ts)
        query["timestamp"] = ts_filter

    cursor = (
        db["telemetry_logs"]
        .find(query, {"_id": 0})
        .sort("timestamp", -1)
        .limit(limit)
    )

    results = []
    async for doc in cursor:
        if isinstance(doc.get("timestamp"), datetime):
            doc["timestamp"] = doc["timestamp"].isoformat()
        results.append(doc)

    return {"count": len(results), "data": results[::-1]}  # Chronological order


def _as_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


# ============================================================
# Daily Stats for Predictive AI
# ============================================================
@app.get("/api/telemetry/daily-stats", summary="Aggregated daily statistics")
async def get_daily_stats(
    request: Request,
    device_id: str = Query(default="esp32-zone1"),
    days:      int = Query(default=7, ge=1, le=30),
):
    _authenticated_user(request)
    db     = get_db()
    cutoff = datetime.now(timezone.utc) - timedelta(days=days)

    pipeline = [
        {"$match": {"metadata.device_id": device_id, "timestamp": {"$gte": cutoff}}},
        {
            "$group": {
                "_id": {
                    "$dateToString": {"format": "%Y-%m-%d", "date": "$timestamp"}
                },
                "temp_min":    {"$min": "$metrics.temperature"},
                "temp_max":    {"$max": "$metrics.temperature"},
                "temp_avg":    {"$avg": "$metrics.temperature"},
                "gas_min":     {"$min": "$metrics.gas_ppm"},
                "gas_max":     {"$max": "$metrics.gas_ppm"},
                "gas_avg":     {"$avg": "$metrics.gas_ppm"},
                "humidity_avg":{"$avg": "$metrics.humidity"},
            }
        },
        {"$sort": {"_id": 1}},
    ]

    results = []
    async for doc in db["telemetry_logs"].aggregate(pipeline):
        results.append({
            "date":        doc["_id"],
            "temp_min":    round(doc["temp_min"], 1),
            "temp_max":    round(doc["temp_max"], 1),
            "temp_avg":    round(doc["temp_avg"], 1),
            "gas_min":     int(doc["gas_min"]),
            "gas_max":     int(doc["gas_max"]),
            "gas_avg":     int(doc["gas_avg"]),
            "humidity_avg":round(doc["humidity_avg"], 1),
        })

    return {"days": days, "data": results}


# ============================================================
# Incidents
# ============================================================
@app.get("/api/incidents", summary="List all incidents")
async def get_incidents(
    request: Request,
    resolved: bool | None = Query(default=None),
    limit:    int         = Query(default=50, ge=1, le=200),
):
    _authenticated_user(request)
    db    = get_db()
    query = {}
    if resolved is not None:
        query["resolved"] = resolved

    cursor = db["incident_logs"].find(query).sort("timestamp", -1).limit(limit)
    docs   = [_serialize(doc) async for doc in cursor]
    return {"count": len(docs), "data": docs}


@app.patch("/api/incidents/{incident_id}/resolve", summary="Mark incident as resolved")
async def resolve_incident(
    incident_id: str,
    request: Request,
    background_tasks: BackgroundTasks,
):
    _authenticated_user(request)
    db = get_db()
    query_list = [{"_id": incident_id}]
    try:
        query_list.append({"_id": ObjectId(incident_id)})
    except Exception:
        pass

    result = await db["incident_logs"].find_one_and_update(
        {"$or": query_list},
        {"$set": {"resolved": True, "resolved_at": datetime.now(timezone.utc)}},
        return_document=True,
    )
    if not result:
        raise HTTPException(status_code=404, detail="Incident not found")

    actor = _actor_from_request(request)
    await _record_activity(
        db,
        actor,
        "resolve",
        "incident",
        incident_id,
        {"device_id": result.get("device_id", "unknown")},
    )

    # Send resolution notification to WhatsApp in background
    background_tasks.add_task(
        send_resolution_notification,
        result.get("device_id", "unknown"),
        incident_id,
        actor.get("name") or actor.get("email") or "Operator",
    )

    return {"success": True, "incident_id": incident_id}


# ============================================================
# Device Config — Publish to MQTT
# ============================================================
class ConfigPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    gas_warning_ppm:     int | None   = Field(default=None, ge=100, le=9999)
    gas_critical_ppm:    int | None   = Field(default=None, ge=100, le=9999)
    temp_warning_c:      float | None = Field(default=None, ge=1, le=100)
    temp_critical_c:     float | None = Field(default=None, ge=1, le=100)
    update_interval_sec: int | None   = Field(default=None, ge=1, le=3600)


# Active in-memory config store
_active_config = {
    "gas_warning_ppm":     1500,
    "gas_critical_ppm":    2500,
    "temp_warning_c":      35.0,
    "temp_critical_c":     40.0,
    "update_interval_sec": 10,
}


CONFIG_DOCUMENT_ID = "zone1"


async def _load_active_config() -> None:
    collection = get_db()["system_config"]
    await collection.update_one(
        {"_id": CONFIG_DOCUMENT_ID},
        {"$setOnInsert": _active_config.copy()},
        upsert=True,
    )
    saved = await collection.find_one({"_id": CONFIG_DOCUMENT_ID})
    if saved:
        _active_config.update({
            key: saved[key] for key in _active_config if key in saved
        })


def _publish_config_on_connect(client, userdata, flags, reason_code, properties):
    if reason_code != 0:
        return
    info = client.publish(
        "rondadigital/zone1/config",
        json.dumps(_active_config),
        qos=1,
        retain=True,
    )
    if info.rc != paho_mqtt.MQTT_ERR_SUCCESS:
        print("[MQTT] Failed to publish persisted device config after reconnect")


@app.post("/api/config", summary="Push threshold config to ESP32 via MQTT")
async def push_config(config: ConfigPayload, request: Request):
    _authenticated_user(request)
    payload = {k: v for k, v in config.model_dump().items() if v is not None}
    if not payload:
        raise HTTPException(status_code=400, detail="No config values provided")

    candidate = {**_active_config, **payload}
    if candidate["gas_warning_ppm"] >= candidate["gas_critical_ppm"]:
        raise HTTPException(status_code=422, detail="Batas kritis gas harus lebih tinggi dari batas waspada")
    if candidate["temp_warning_c"] >= candidate["temp_critical_c"]:
        raise HTTPException(status_code=422, detail="Batas kritis suhu harus lebih tinggi dari batas waspada")

    topic = "rondadigital/zone1/config"
    await get_db()["system_config"].update_one(
        {"_id": CONFIG_DOCUMENT_ID},
        {"$set": payload},
        upsert=True,
    )
    _active_config.update(payload)
    delivery_status = "pending"
    if _publish_client and _publish_client.is_connected():
        info = _publish_client.publish(topic, json.dumps(_active_config), qos=1, retain=True)
        if info.rc == paho_mqtt.MQTT_ERR_SUCCESS:
            delivery_status = "published"

    await _record_activity(
        get_db(),
        _actor_from_request(request),
        "update",
        "configuration",
        topic,
        {"fields": sorted(payload.keys())},
    )

    return {
        "success":   True,
        "topic":     topic,
        "payload":   _active_config.copy(),
        "delivery_status": delivery_status,
    }


@app.get("/api/config/current", summary="Get persisted device configuration")
async def get_current_config(request: Request):
    _authenticated_user(request)
    return _active_config.copy()


# ============================================================
# AI Endpoints
# ============================================================
@app.get("/api/ai/predictive", summary="AI predictive maintenance insight")
async def ai_predictive(
    request: Request,
    device_id: str = Query(default="esp32-zone1"),
    days: int = Query(default=1, ge=1, le=30),
):
    _authenticated_user(request)
    db     = get_db()
    cutoff = datetime.now(timezone.utc) - timedelta(days=days)

    pipeline = [
        {"$match": {"metadata.device_id": device_id, "timestamp": {"$gte": cutoff}}},
        {
            "$group": {
                "_id": None,
                "temp_min":    {"$min": "$metrics.temperature"},
                "temp_max":    {"$max": "$metrics.temperature"},
                "temp_avg":    {"$avg": "$metrics.temperature"},
                "gas_min":     {"$min": "$metrics.gas_ppm"},
                "gas_max":     {"$max": "$metrics.gas_ppm"},
                "gas_avg":     {"$avg": "$metrics.gas_ppm"},
                "humidity_avg":{"$avg": "$metrics.humidity"},
            }
        },
    ]

    stats: dict = {}
    async for doc in db["telemetry_logs"].aggregate(pipeline):
        stats = {
            "date":         datetime.now().strftime("%Y-%m-%d"),
            "temp_min":     round(doc.get("temp_min", 0), 1),
            "temp_max":     round(doc.get("temp_max", 0), 1),
            "temp_avg":     round(doc.get("temp_avg", 0), 1),
            "gas_min":      int(doc.get("gas_min", 0)),
            "gas_max":      int(doc.get("gas_max", 0)),
            "gas_avg":      int(doc.get("gas_avg", 0)),
            "humidity_avg": round(doc.get("humidity_avg", 0), 1),
        }

    if not stats:
        return {"insight": "Belum ada data sensor yang cukup untuk analisis prediktif."}

    insight = await generate_predictive_insight(stats)
    return {"insight": insight, "stats": stats}


class ChatRequest(BaseModel):
    message:      str
    device_id:    str | None = None
    chat_history: list[dict] | None = None


@app.post("/api/ai/chat", summary="Context-aware AI chat")
async def ai_chat(req: ChatRequest, request: Request):
    _authenticated_user(request)
    db     = get_db()
    cutoff = datetime.now(timezone.utc) - timedelta(hours=24)

    query: dict = {"timestamp": {"$gte": cutoff}}
    if req.device_id:
        query["metadata.device_id"] = req.device_id

    cursor = (
        db["telemetry_logs"]
        .find(
            query,
            {"metrics": 1, "metadata": 1, "status": 1, "timestamp": 1, "_id": 0},
        )
        .sort("timestamp", -1)
        .limit(200)
    )

    telemetry_context = []
    async for doc in cursor:
        telemetry_context.append({
            "timestamp":   doc["timestamp"].isoformat(),
            "device_id":   doc.get("metadata", {}).get("device_id"),
            "temperature": doc["metrics"].get("temperature"),
            "humidity":    doc["metrics"].get("humidity"),
            "gas_ppm":     doc["metrics"].get("gas_ppm"),
            "status":      doc.get("status"),
        })
    telemetry_context.reverse()  # Chronological

    response = await chat_with_context(
        req.message,
        telemetry_context,
        req.chat_history,
    )
    return {"response": response}


# ============================================================
# Reports
# ============================================================
@app.get("/api/reports", summary="Telemetry and incident report")
async def get_report(
    request: Request,
    device_id: str = Query(default="esp32-zone1"),
    days: int = Query(default=7, ge=1, le=90),
):
    _authenticated_user(request)
    db = get_db()
    cutoff = datetime.now(timezone.utc) - timedelta(days=days)
    telemetry_match = {
        "metadata.device_id": device_id,
        "timestamp": {"$gte": cutoff},
    }

    summary_pipeline = [
        {"$match": telemetry_match},
        {"$group": {
            "_id": None,
            "samples": {"$sum": 1},
            "temp_min": {"$min": "$metrics.temperature"},
            "temp_max": {"$max": "$metrics.temperature"},
            "temp_avg": {"$avg": "$metrics.temperature"},
            "gas_max": {"$max": "$metrics.gas_ppm"},
            "gas_avg": {"$avg": "$metrics.gas_ppm"},
            "humidity_avg": {"$avg": "$metrics.humidity"},
        }},
    ]
    summary_docs = [doc async for doc in db["telemetry_logs"].aggregate(summary_pipeline)]
    raw_summary = summary_docs[0] if summary_docs else {}

    daily_pipeline = [
        {"$match": telemetry_match},
        {"$group": {
            "_id": {"$dateToString": {"format": "%Y-%m-%d", "date": "$timestamp"}},
            "samples": {"$sum": 1},
            "temp_min": {"$min": "$metrics.temperature"},
            "temp_max": {"$max": "$metrics.temperature"},
            "temp_avg": {"$avg": "$metrics.temperature"},
            "gas_max": {"$max": "$metrics.gas_ppm"},
            "gas_avg": {"$avg": "$metrics.gas_ppm"},
            "humidity_avg": {"$avg": "$metrics.humidity"},
        }},
        {"$sort": {"_id": 1}},
    ]
    daily = []
    async for doc in db["telemetry_logs"].aggregate(daily_pipeline):
        daily.append({
            "date": doc["_id"],
            "samples": doc["samples"],
            "temp_min": round(doc["temp_min"] or 0, 1),
            "temp_max": round(doc["temp_max"] or 0, 1),
            "temp_avg": round(doc["temp_avg"] or 0, 1),
            "gas_max": round(doc["gas_max"] or 0),
            "gas_avg": round(doc["gas_avg"] or 0),
            "humidity_avg": round(doc["humidity_avg"] or 0, 1),
        })

    incident_match = {"timestamp": {"$gte": cutoff}, "device_id": device_id}
    incident_pipeline = [
        {"$match": incident_match},
        {"$group": {"_id": "$resolved", "count": {"$sum": 1}}},
    ]
    incident_counts = {doc["_id"]: doc["count"] async for doc in db["incident_logs"].aggregate(incident_pipeline)}

    return {
        "device_id": device_id,
        "days": days,
        "summary": {
            "samples": raw_summary.get("samples", 0),
            "temp_min": round(raw_summary.get("temp_min") or 0, 1),
            "temp_max": round(raw_summary.get("temp_max") or 0, 1),
            "temp_avg": round(raw_summary.get("temp_avg") or 0, 1),
            "gas_max": round(raw_summary.get("gas_max") or 0),
            "gas_avg": round(raw_summary.get("gas_avg") or 0),
            "humidity_avg": round(raw_summary.get("humidity_avg") or 0, 1),
            "incidents": sum(incident_counts.values()),
            "open_incidents": incident_counts.get(False, 0),
        },
        "daily": daily,
    }


# ============================================================
# Zones
# ============================================================
class ZoneCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    location: str = Field(default="", max_length=160)
    device_ids: list[str] = Field(default_factory=list)
    active: bool = True


class ZoneUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=80)
    location: str | None = Field(default=None, max_length=160)
    device_ids: list[str] | None = None
    active: bool | None = None


def _mongo_id_filter(value: str) -> dict:
    try:
        return {"_id": ObjectId(value)}
    except (InvalidId, TypeError):
        return {"_id": value}


@app.get("/api/zones", summary="List operational zones and discovered devices")
async def list_zones(request: Request):
    _authenticated_user(request)
    db = get_db()
    zones = []
    async for doc in db["zones"].find().sort("name", 1):
        zone = _serialize(doc)
        zone.pop("name_key", None)
        zones.append(zone)
    device_pipeline = [
        {"$group": {
            "_id": "$metadata.device_id",
            "location": {"$last": "$metadata.location"},
        }},
        {"$sort": {"_id": 1}},
    ]
    devices = [
        {"device_id": doc["_id"], "location": doc.get("location", "")}
        async for doc in db["telemetry_logs"].aggregate(device_pipeline)
        if doc.get("_id")
    ]
    return {"data": zones, "devices": devices}


@app.post("/api/zones", summary="Create an operational zone")
async def create_zone(payload: ZoneCreate, request: Request):
    actor = _authenticated_user(request)
    db = get_db()
    name = payload.name.strip()
    if not name:
        raise HTTPException(status_code=422, detail="Nama zona wajib diisi")
    name_key = " ".join(name.casefold().split())
    if await db["zones"].find_one({"name_key": name_key}):
        raise HTTPException(status_code=409, detail="Nama zona sudah digunakan")

    now = datetime.now(timezone.utc)
    zone = {
        **payload.model_dump(),
        "name": name,
        "name_key": name_key,
        "location": payload.location.strip(),
        "device_ids": sorted(set(device.strip() for device in payload.device_ids if device.strip())),
        "created_at": now,
        "updated_at": now,
        "created_by": actor["email"],
    }
    try:
        result = await db["zones"].insert_one(zone)
    except DuplicateKeyError as exc:
        raise HTTPException(status_code=409, detail="Nama zona sudah digunakan") from exc
    zone["_id"] = result.inserted_id
    await _record_activity(db, actor, "create", "zone", str(result.inserted_id), {"name": name})
    response_zone = _serialize(zone)
    response_zone.pop("name_key", None)
    return {"data": response_zone}


@app.patch("/api/zones/{zone_id}", summary="Update an operational zone")
async def update_zone(zone_id: str, payload: ZoneUpdate, request: Request):
    actor = _authenticated_user(request)
    db = get_db()
    updates = payload.model_dump(exclude_unset=True)
    if not updates:
        raise HTTPException(status_code=400, detail="Tidak ada perubahan")
    if "name" in updates:
        name = (updates["name"] or "").strip()
        if not name:
            raise HTTPException(status_code=422, detail="Nama zona wajib diisi")
        updates["name"] = name
        updates["name_key"] = " ".join(name.casefold().split())
    if "location" in updates and updates["location"] is not None:
        updates["location"] = updates["location"].strip()
    if "device_ids" in updates and updates["device_ids"] is not None:
        updates["device_ids"] = sorted(set(device.strip() for device in updates["device_ids"] if device.strip()))
    updates["updated_at"] = datetime.now(timezone.utc)

    zone_filter = _mongo_id_filter(zone_id)
    current = await db["zones"].find_one(zone_filter)
    if not current:
        raise HTTPException(status_code=404, detail="Zona tidak ditemukan")
    if "name_key" in updates:
        duplicate = await db["zones"].find_one({
            "name_key": updates["name_key"],
            "_id": {"$ne": current["_id"]},
        })
        if duplicate:
            raise HTTPException(status_code=409, detail="Nama zona sudah digunakan")

    try:
        await db["zones"].update_one(zone_filter, {"$set": updates})
    except DuplicateKeyError as exc:
        raise HTTPException(status_code=409, detail="Nama zona sudah digunakan") from exc
    updated = await db["zones"].find_one(zone_filter)
    if not updated:
        raise HTTPException(status_code=404, detail="Zona tidak ditemukan")
    await _record_activity(
        db, actor, "update", "zone", zone_id,
        {"fields": sorted(key for key in updates if key != "updated_at")},
    )
    response_zone = _serialize(updated)
    response_zone.pop("name_key", None)
    return {"data": response_zone}


@app.delete("/api/zones/{zone_id}", summary="Delete an operational zone")
async def delete_zone(zone_id: str, request: Request):
    actor = _authenticated_user(request)
    db = get_db()
    zone = await db["zones"].find_one_and_delete(_mongo_id_filter(zone_id))
    if not zone:
        raise HTTPException(status_code=404, detail="Zona tidak ditemukan")
    await _record_activity(db, actor, "delete", "zone", zone_id, {"name": zone["name"]})
    return {"success": True}


# ============================================================
# Maintenance schedule
# ============================================================
class MaintenanceCreate(BaseModel):
    device_id: str = Field(min_length=1, max_length=120)
    task: str = Field(min_length=1, max_length=160)
    scheduled_at: datetime
    notes: str = Field(default="", max_length=1000)


class MaintenanceUpdate(BaseModel):
    task: str | None = Field(default=None, min_length=1, max_length=160)
    scheduled_at: datetime | None = None
    notes: str | None = Field(default=None, max_length=1000)
    status: Literal["planned", "completed", "cancelled"] | None = None


@app.get("/api/maintenance", summary="List sensor maintenance records")
async def list_maintenance(
    request: Request,
    device_id: str | None = Query(default=None),
    status: Literal["planned", "completed", "cancelled"] | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
):
    _authenticated_user(request)
    query = {}
    if device_id:
        query["device_id"] = device_id
    if status:
        query["status"] = status
    cursor = get_db()["maintenance_records"].find(query).sort("scheduled_at", -1).limit(limit)
    docs = [_serialize(doc) async for doc in cursor]
    return {"count": len(docs), "data": docs}


@app.post("/api/maintenance", summary="Schedule sensor maintenance")
async def create_maintenance(payload: MaintenanceCreate, request: Request):
    actor = _authenticated_user(request)
    db = get_db()
    device_id = payload.device_id.strip()
    task = payload.task.strip()
    if not device_id or not task:
        raise HTTPException(status_code=422, detail="Perangkat dan pekerjaan wajib diisi")

    now = datetime.now(timezone.utc)
    scheduled_at = payload.scheduled_at
    if scheduled_at.tzinfo is None:
        scheduled_at = scheduled_at.replace(tzinfo=timezone.utc)
    record = {
        **payload.model_dump(),
        "device_id": device_id,
        "task": task,
        "scheduled_at": scheduled_at,
        "status": "planned",
        "notes": payload.notes.strip(),
        "created_at": now,
        "updated_at": now,
        "created_by": actor["email"],
    }
    result = await db["maintenance_records"].insert_one(record)
    record["_id"] = result.inserted_id
    await _record_activity(
        db, actor, "create", "maintenance", str(result.inserted_id),
        {"device_id": device_id, "task": task},
    )
    return {"data": _serialize(record)}


@app.patch("/api/maintenance/{record_id}", summary="Update a maintenance record")
async def update_maintenance(record_id: str, payload: MaintenanceUpdate, request: Request):
    actor = _authenticated_user(request)
    db = get_db()
    record_filter = _mongo_id_filter(record_id)
    if not await db["maintenance_records"].find_one(record_filter):
        raise HTTPException(status_code=404, detail="Jadwal pemeliharaan tidak ditemukan")

    updates = payload.model_dump(exclude_unset=True)
    if not updates:
        raise HTTPException(status_code=400, detail="Tidak ada perubahan")
    if "task" in updates:
        updates["task"] = (updates["task"] or "").strip()
        if not updates["task"]:
            raise HTTPException(status_code=422, detail="Pekerjaan wajib diisi")
    if "scheduled_at" in updates and updates["scheduled_at"] and updates["scheduled_at"].tzinfo is None:
        updates["scheduled_at"] = updates["scheduled_at"].replace(tzinfo=timezone.utc)
    if updates.get("status") == "completed":
        updates["completed_at"] = datetime.now(timezone.utc)
    elif updates.get("status") in {"planned", "cancelled"}:
        updates["completed_at"] = None
    updates["updated_at"] = datetime.now(timezone.utc)

    await db["maintenance_records"].update_one(record_filter, {"$set": updates})
    updated = await db["maintenance_records"].find_one(record_filter)
    await _record_activity(
        db, actor, "update", "maintenance", record_id,
        {"fields": sorted(key for key in updates if key != "updated_at")},
    )
    return {"data": _serialize(updated)}


@app.delete("/api/maintenance/{record_id}", summary="Delete a maintenance record")
async def delete_maintenance(record_id: str, request: Request):
    actor = _authenticated_user(request)
    db = get_db()
    record = await db["maintenance_records"].find_one_and_delete(_mongo_id_filter(record_id))
    if not record:
        raise HTTPException(status_code=404, detail="Jadwal pemeliharaan tidak ditemukan")
    await _record_activity(
        db, actor, "delete", "maintenance", record_id,
        {"device_id": record["device_id"], "task": record["task"]},
    )
    return {"success": True}


# ============================================================
# Activity log
# ============================================================
@app.get("/api/activity", summary="List user and system activity")
async def list_activity(
    request: Request,
    entity_type: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
):
    _authenticated_user(request)
    query = {"entity_type": entity_type} if entity_type else {}
    cursor = get_db()["activity_logs"].find(query).sort("timestamp", -1).limit(limit)
    docs = [_serialize(doc) async for doc in cursor]
    return {"count": len(docs), "data": docs}


# ============================================================
# Health Check
# ============================================================
@app.get("/health", summary="Health check")
async def health():
    try:
        await get_db().command("ping")
        mongodb = "up"
    except Exception as exc:
        print(f"[Health] MongoDB ping failed: {exc}")
        mongodb = "down"

    services = {
        "mongodb": mongodb,
        "mqtt_listener": "up" if mqtt_listener_connected() else "down",
        "mqtt_publisher": "up" if _publish_client and _publish_client.is_connected() else "down",
    }
    healthy = all(status == "up" for status in services.values())
    response = {
        "status": "ok" if healthy else "degraded",
        "service": "RondaDigital.ai Backend",
        "dependencies": services,
        "ts": datetime.now(timezone.utc).isoformat(),
    }
    return response if healthy else JSONResponse(status_code=503, content=response)


# ============================================================
# Entrypoint
# ============================================================
if __name__ == "__main__":
    import uvicorn
    uvicorn.run("api:app", host="0.0.0.0", port=8000, reload=True)
