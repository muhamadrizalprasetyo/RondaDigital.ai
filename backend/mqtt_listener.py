# ============================================================
# mqtt_listener.py — Async MQTT Subscriber & Alert Router
# RondaDigital.ai Backend
# ============================================================
import os
import json
import asyncio
import threading
from datetime import datetime, timezone
from typing import Any

import paho.mqtt.client as mqtt_client
from dotenv import load_dotenv

from db.mongo import get_db, init_collections
from services.gemini_service import generate_incident_plan
from services.telegram_notifier import send_critical_alert

load_dotenv()

MQTT_BROKER = os.getenv("MQTT_BROKER", "localhost")
MQTT_PORT   = int(os.getenv("MQTT_PORT", 1883))
TOPIC_SUB   = "rondadigital/zone1/#"

# ── Shared asyncio event loop (owned by listener thread) ─────
_loop: asyncio.AbstractEventLoop | None = None

# ── SSE broadcast queue (consumed by FastAPI /api/stream) ────
sse_queue: asyncio.Queue = asyncio.Queue(maxsize=500)


# ============================================================
# MQTT Client Callbacks
# ============================================================
def on_connect(client, userdata, flags, reason_code, properties):
    if reason_code == 0:
        print(f"[MQTT] Connected to {MQTT_BROKER}:{MQTT_PORT}")
        client.subscribe(TOPIC_SUB, qos=1)
        print(f"[MQTT] Subscribed to {TOPIC_SUB}")
    else:
        print(f"[MQTT] Connection failed: rc={reason_code}")


def on_disconnect(client, userdata, disconnect_flags, reason_code, properties):
    print(f"[MQTT] Disconnected (rc={reason_code}) — will auto-reconnect")


def on_message(client, userdata, msg):
    """
    Called in the paho thread. Dispatches processing to the asyncio loop.
    """
    topic   = msg.topic
    payload = msg.payload.decode("utf-8", errors="replace")
    print(f"[MQTT] ← {topic}: {payload[:120]}")

    if _loop and _loop.is_running():
        asyncio.run_coroutine_threadsafe(
            _dispatch(topic, payload), _loop
        )


# ============================================================
# Async Dispatch — runs in asyncio event loop
# ============================================================
async def _dispatch(topic: str, payload: str):
    try:
        data: dict[str, Any] = json.loads(payload)
    except json.JSONDecodeError:
        print(f"[MQTT] ⚠️  Invalid JSON on topic {topic}")
        return

    if topic.endswith("/telemetry"):
        await _handle_telemetry(data)
    elif topic.endswith("/alerts"):
        await _handle_alert(data)
    # /status and /config topics are informational — logged only


async def _handle_telemetry(data: dict):
    db = get_db()
    doc = {
        "timestamp": datetime.now(timezone.utc),
        "metadata": {
            "device_id": data.get("device_id", "unknown"),
            "location":  data.get("location", "Unknown"),
        },
        "metrics": {
            "temperature": data.get("temperature", 0.0),
            "humidity":    data.get("humidity", 0.0),
            "gas_ppm":     data.get("gas_ppm", 0),
        },
        "status":         data.get("status", "NORMAL"),
        "trigger_reason": data.get("trigger_reason", "unknown"),
    }
    await db["telemetry_logs"].insert_one(doc)

    # Push to SSE queue (non-blocking drop if full)
    sse_payload = {
        "type":        "telemetry",
        "device_id":   data.get("device_id"),
        "temperature": data.get("temperature"),
        "humidity":    data.get("humidity"),
        "gas_ppm":     data.get("gas_ppm"),
        "status":      data.get("status"),
        "ts":          datetime.now(timezone.utc).isoformat(),
    }
    try:
        sse_queue.put_nowait(sse_payload)
    except asyncio.QueueFull:
        pass  # Drop oldest is handled by consumer


async def _handle_alert(data: dict):
    status    = data.get("status", "NORMAL")
    gas_ppm   = data.get("gas_ppm", 0)
    temp      = data.get("temperature", 0.0)
    humidity  = data.get("humidity", 0.0)
    device_id = data.get("device_id", "unknown")
    location  = data.get("location", "Zone 1")

    # Always push alert event to SSE queue for real-time UI notification
    sse_payload = {
        "type":        "alert",
        "device_id":   device_id,
        "status":      status,
        "gas_ppm":     gas_ppm,
        "temperature": temp,
        "humidity":    humidity,
        "ts":          datetime.now(timezone.utc).isoformat(),
    }
    try:
        sse_queue.put_nowait(sse_payload)
    except asyncio.QueueFull:
        pass

    if status != "CRITICAL":
        return  # Only generate AI incident action plan & Telegram for CRITICAL alerts

    db = get_db()

    # ── Fetch last 10 minutes of telemetry for context ───────
    from datetime import timedelta
    cutoff = datetime.now(timezone.utc) - timedelta(minutes=10)
    cursor = db["telemetry_logs"].find(
        {
            "metadata.device_id": device_id,
            "timestamp": {"$gte": cutoff},
        },
        {"metrics": 1, "status": 1, "timestamp": 1, "_id": 0},
    ).sort("timestamp", 1)

    telemetry_array = []
    async for doc in cursor:
        telemetry_array.append({
            "timestamp":   doc["timestamp"].isoformat(),
            "temperature": doc["metrics"].get("temperature"),
            "humidity":    doc["metrics"].get("humidity"),
            "gas_ppm":     doc["metrics"].get("gas_ppm"),
            "status":      doc.get("status"),
        })

    # ── Run Gemini & Telegram concurrently ───────────────────
    ai_plan = ""
    try:
        gemini_task   = generate_incident_plan(telemetry_array)
        telegram_task = send_critical_alert(device_id, gas_ppm, temp, humidity, location)
        results       = await asyncio.gather(gemini_task, telegram_task, return_exceptions=True)
        ai_plan       = results[0] if isinstance(results[0], str) else "AI plan generation failed."
    except Exception as e:
        print(f"[Alert] AI/Telegram error: {e}")
        ai_plan = f"Error generating plan: {e}"

    # ── Persist incident log ──────────────────────────────────
    incident = {
        "timestamp":    datetime.now(timezone.utc),
        "device_id":    device_id,
        "location":     location,
        "severity":     "CRITICAL",
        "peak_gas_ppm": gas_ppm,
        "temperature":  temp,
        "humidity":     humidity,
        "ai_action_plan": ai_plan,
        "resolved":     False,
    }
    result = await db["incident_logs"].insert_one(incident)
    print(f"[Alert] Incident logged: {result.inserted_id}")

    # ── Push to SSE queue ─────────────────────────────────────
    sse_payload = {
        "type":      "alert",
        "device_id": device_id,
        "status":    "CRITICAL",
        "gas_ppm":   gas_ppm,
        "ts":        datetime.now(timezone.utc).isoformat(),
    }
    try:
        sse_queue.put_nowait(sse_payload)
    except asyncio.QueueFull:
        pass


# ============================================================
# MQTT Client Bootstrap (runs in a background thread)
# ============================================================
def start_mqtt_listener(loop: asyncio.AbstractEventLoop):
    """
    Called from api.py lifespan. Starts paho client in a daemon thread
    and binds it to the provided asyncio event loop.
    """
    global _loop
    _loop = loop

    client = mqtt_client.Client(
        mqtt_client.CallbackAPIVersion.VERSION2,
        client_id="rondadigital-backend",
        clean_session=True,
    )
    client.on_connect    = on_connect
    client.on_disconnect = on_disconnect
    client.on_message    = on_message

    def _run():
        try:
            client.connect_async(MQTT_BROKER, MQTT_PORT, keepalive=60)
            client.loop_forever(retry_first_connection=True)
        except Exception as e:
            print(f"[MQTT] ⚠️  Listener thread exception: {e}")

    thread = threading.Thread(target=_run, daemon=True, name="mqtt-listener")
    thread.start()
    print(f"[MQTT] Listener thread started → {MQTT_BROKER}:{MQTT_PORT} (auto-retry active)")
    return client
