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
from typing import AsyncGenerator

import paho.mqtt.client as paho_mqtt
from bson import ObjectId
from fastapi import FastAPI, HTTPException, Query, BackgroundTasks, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sse_starlette.sse import EventSourceResponse
from dotenv import load_dotenv

from db.mongo import get_db, init_collections, close_client
from mqtt_listener import start_mqtt_listener, sse_queue
from services.gemini_service import (
    generate_predictive_insight,
    chat_with_context,
)
from services.telegram_notifier import send_resolution_notification
from services.auth_service import (
    authenticate_user,
    create_access_token,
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

    # 1. Init MongoDB collections
    await init_collections()

    # 2. Start MQTT listener in background thread
    loop = asyncio.get_event_loop()
    start_mqtt_listener(loop)

    # 3. Create a separate paho client just for publishing config
    _publish_client = paho_mqtt.Client(
        paho_mqtt.CallbackAPIVersion.VERSION2,
        client_id="rondadigital-api-publisher",
    )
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


@app.get("/api/auth/me", summary="Verify JWT token and return active user profile")
async def get_current_user(request: Request):
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token autentikasi tidak ditemukan")
    
    token = auth_header.split(" ")[1]
    payload = verify_access_token(token)
    if not payload:
        raise HTTPException(status_code=401, detail="Token tidak valid atau telah kedaluwarsa")
    
    return {
        "authenticated": True,
        "user": {
            "email": payload.get("sub"),
            "name":  payload.get("name"),
            "role":  payload.get("role"),
        },
    }


# ── BSON ObjectId serializer ─────────────────────────────────
def _serialize(doc: dict) -> dict:
    doc["_id"] = str(doc["_id"])
    if isinstance(doc.get("timestamp"), datetime):
        doc["timestamp"] = doc["timestamp"].isoformat()
    return doc


# ============================================================
# SSE — Live Data Stream
# ============================================================
@app.get("/api/stream", response_class=EventSourceResponse, summary="Server-Sent Events live telemetry")
async def stream(request: Request, device_id: str | None = Query(default=None)):
    async def event_generator() -> AsyncGenerator:
        # Send a keep-alive comment every 15s to prevent proxy timeouts
        heartbeat_task = asyncio.create_task(_sse_heartbeat())
        try:
            while True:
                if await request.is_disconnected():
                    break
                try:
                    data = await asyncio.wait_for(sse_queue.get(), timeout=15.0)
                    if device_id and data.get("device_id") != device_id:
                        continue
                    yield {"data": json.dumps(data)}
                except asyncio.TimeoutError:
                    yield {"comment": "keepalive"}
        finally:
            heartbeat_task.cancel()

    return EventSourceResponse(event_generator())


async def _sse_heartbeat():
    while True:
        await asyncio.sleep(15)


# ============================================================
# Telemetry — Historical Query
# ============================================================
@app.get("/api/telemetry", summary="Query historical telemetry")
async def get_telemetry(
    device_id: str  = Query(default="esp32-zone1"),
    from_ts:   str  = Query(default=None, alias="from"),
    to_ts:     str  = Query(default=None, alias="to"),
    limit:     int  = Query(default=500, le=5000),
):
    db    = get_db()
    query: dict = {"metadata.device_id": device_id}

    if from_ts or to_ts:
        ts_filter: dict = {}
        if from_ts:
            ts_filter["$gte"] = datetime.fromisoformat(from_ts).replace(tzinfo=timezone.utc)
        if to_ts:
            ts_filter["$lte"] = datetime.fromisoformat(to_ts).replace(tzinfo=timezone.utc)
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


# ============================================================
# Daily Stats for Predictive AI
# ============================================================
@app.get("/api/telemetry/daily-stats", summary="Aggregated daily statistics")
async def get_daily_stats(
    device_id: str = Query(default="esp32-zone1"),
    days:      int = Query(default=7, le=30),
):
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
    resolved: bool | None = Query(default=None),
    limit:    int         = Query(default=50, le=200),
):
    db    = get_db()
    query = {}
    if resolved is not None:
        query["resolved"] = resolved

    cursor = db["incident_logs"].find(query).sort("timestamp", -1).limit(limit)
    docs   = [_serialize(doc) async for doc in cursor]
    return {"count": len(docs), "data": docs}


@app.patch("/api/incidents/{incident_id}/resolve", summary="Mark incident as resolved")
async def resolve_incident(incident_id: str, background_tasks: BackgroundTasks):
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

    # Send resolution notification to Telegram in background
    background_tasks.add_task(
        send_resolution_notification,
        result.get("device_id", "unknown"),
        incident_id,
    )

    return {"success": True, "incident_id": incident_id}


# ============================================================
# Device Config — Publish to MQTT
# ============================================================
class ConfigPayload(BaseModel):
    gas_warning_ppm:     int | None   = None
    gas_critical_ppm:    int | None   = None
    temp_warning_c:      float | None = None
    temp_critical_c:     float | None = None
    wifi_ssid:           str | None   = None
    wifi_password:       str | None   = None
    mqtt_broker:         str | None   = None
    mqtt_port:           int | None   = None
    update_interval_sec: int | None   = None


# Active in-memory config store
_active_config = {
    "gas_warning_ppm":     1500,
    "gas_critical_ppm":    2500,
    "temp_warning_c":      35.0,
    "temp_critical_c":     40.0,
    "wifi_ssid":           "Sekretariat_HMTI_WiFi",
    "wifi_password":       "",
    "mqtt_broker":         "192.168.1.6",
    "mqtt_port":           1883,
    "update_interval_sec": 2,
}


@app.post("/api/config", summary="Push threshold config to ESP32 via MQTT")
async def push_config(config: ConfigPayload):
    if not _publish_client or not _publish_client.is_connected():
        raise HTTPException(status_code=503, detail="MQTT publisher not connected")

    payload = {k: v for k, v in config.model_dump().items() if v is not None}
    if not payload:
        raise HTTPException(status_code=400, detail="No config values provided")

    # Update active config store
    _active_config.update(payload)

    topic = "rondadigital/zone1/config"
    info  = _publish_client.publish(topic, json.dumps(payload), qos=1)

    return {
        "success":   True,
        "topic":     topic,
        "payload":   payload,
        "mqtt_mid":  info.mid,
    }


@app.get("/api/config/current", summary="Get last known config from DB")
async def get_current_config():
    return _active_config


# ============================================================
# AI Endpoints
# ============================================================
@app.get("/api/ai/predictive", summary="AI predictive maintenance insight")
async def ai_predictive(device_id: str = Query(default="esp32-zone1")):
    db     = get_db()
    cutoff = datetime.now(timezone.utc) - timedelta(hours=24)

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
    chat_history: list[dict] | None = None


@app.post("/api/ai/chat", summary="Context-aware AI chat")
async def ai_chat(req: ChatRequest):
    db     = get_db()
    cutoff = datetime.now(timezone.utc) - timedelta(hours=24)

    cursor = (
        db["telemetry_logs"]
        .find(
            {"timestamp": {"$gte": cutoff}},
            {"metrics": 1, "status": 1, "timestamp": 1, "_id": 0},
        )
        .sort("timestamp", -1)
        .limit(200)
    )

    telemetry_context = []
    async for doc in cursor:
        telemetry_context.append({
            "timestamp":   doc["timestamp"].isoformat(),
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
# Health Check
# ============================================================
@app.get("/health", summary="Health check")
async def health():
    return {
        "status": "ok",
        "service": "RondaDigital.ai Backend",
        "ts": datetime.now(timezone.utc).isoformat(),
    }


# ============================================================
# Entrypoint
# ============================================================
if __name__ == "__main__":
    import uvicorn
    uvicorn.run("api:app", host="0.0.0.0", port=8000, reload=True)
