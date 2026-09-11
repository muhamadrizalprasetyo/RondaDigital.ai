"""
seed_dummy_data.py — Generate dummy data for RondaDigital.ai dashboard
Run: python seed_dummy_data.py

Inserts:
  - telemetry_logs : 7 hari data sensor (suhu, kelembaban, gas_ppm) setiap 1 menit
  - incident_logs  : beberapa incident CRITICAL yang realistis
"""

import os
import asyncio
import random
import math
from datetime import datetime, timezone, timedelta

from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import ASCENDING, DESCENDING

load_dotenv()

MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017")
MONGO_DB  = os.getenv("MONGO_DB", "rondadigital")

DEVICE_ID = "esp32-zone1"
LOCATION  = "Zone 1 - Server Room"

# ── Rentang data realistis ─────────────────────────────────────
TEMP_BASE     = 28.0   # °C baseline
HUMIDITY_BASE = 62.0   # % baseline
GAS_BASE      = 450    # ppm baseline (udara normal ~400 ppm)

DAYS_BACK     = 7      # Hari ke belakang
INTERVAL_SEC  = 60     # 1 data per menit


def simulate_temperature(t: datetime, noise: float) -> float:
    """Suhu berfluktuasi mengikuti pola harian (pagi dingin, siang panas)."""
    hour = t.hour + t.minute / 60
    daily_cycle = 3.0 * math.sin((hour - 6) * math.pi / 12)  # Peak di jam 18
    return round(TEMP_BASE + daily_cycle + noise, 1)


def simulate_humidity(temp: float, noise: float) -> float:
    """Kelembaban berkorelasi negatif dengan suhu."""
    base = HUMIDITY_BASE - (temp - TEMP_BASE) * 1.5
    return round(max(30.0, min(95.0, base + noise)), 1)


def simulate_gas_ppm(t: datetime, noise: float, spike: bool = False) -> int:
    """Gas PPM naik sedikit di jam sibuk, spike saat incident."""
    hour = t.hour
    work_hours_factor = 1.2 if 8 <= hour <= 17 else 1.0
    base = GAS_BASE * work_hours_factor
    if spike:
        base += random.uniform(1800, 2800)
    return max(200, int(base + noise * 50))


def get_status(temp: float, gas_ppm: int) -> str:
    if gas_ppm >= 2500 or temp >= 40.0:
        return "CRITICAL"
    if gas_ppm >= 1500 or temp >= 35.0:
        return "WARNING"
    return "NORMAL"


async def seed(clear_existing: bool = True):
    client = AsyncIOMotorClient(MONGO_URI)
    db = client[MONGO_DB]

    print(f"[Seed] Terhubung ke MongoDB: {MONGO_URI} / {MONGO_DB}")

    # ── Pastikan collections sudah ada ─────────────────────────
    existing = await db.list_collection_names()

    if "telemetry_logs" not in existing:
        await db.create_collection(
            "telemetry_logs",
            timeseries={
                "timeField": "timestamp",
                "metaField": "metadata",
                "granularity": "seconds",
            },
            expireAfterSeconds=60 * 60 * 24 * 90,
        )
        print("[Seed] Created time-series collection: telemetry_logs")

    if "incident_logs" not in existing:
        await db.create_collection("incident_logs")
        await db["incident_logs"].create_index(
            [("timestamp", DESCENDING)], name="timestamp_desc"
        )
        print("[Seed] Created collection: incident_logs")

    # ── Bersihkan data lama (opsional) ─────────────────────────
    if clear_existing:
        # Time-series collection tidak bisa di-delete dokumen biasa, drop & recreate
        try:
            await db["telemetry_logs"].drop()
            print("[Seed] Dropped telemetry_logs")
        except Exception:
            pass
        await db.create_collection(
            "telemetry_logs",
            timeseries={
                "timeField": "timestamp",
                "metaField": "metadata",
                "granularity": "seconds",
            },
            expireAfterSeconds=60 * 60 * 24 * 90,
        )

        deleted = await db["incident_logs"].delete_many(
            {"device_id": DEVICE_ID}
        )
        print(f"[Seed] Removed {deleted.deleted_count} incident_logs lama")

    # ── Generate telemetry_logs ─────────────────────────────────
    now   = datetime.now(timezone.utc)
    start = now - timedelta(days=DAYS_BACK)

    # Jadwal incident spike (waktu-waktu di mana gas spike)
    spike_windows = [
        (start + timedelta(days=1, hours=14, minutes=30), 20),   # Hari ke-2
        (start + timedelta(days=3, hours=9, minutes=0),  15),    # Hari ke-4
        (start + timedelta(days=5, hours=21, minutes=45), 25),   # Hari ke-6
    ]

    def in_spike(t: datetime):
        for spike_start, duration_min in spike_windows:
            if spike_start <= t <= spike_start + timedelta(minutes=duration_min):
                return True
        return False

    telemetry_batch = []
    t = start
    total_docs = 0

    print(f"[Seed] Generating telemetry dari {start.strftime('%Y-%m-%d %H:%M')} "
          f"sampai {now.strftime('%Y-%m-%d %H:%M')} ...")

    while t <= now:
        noise_temp = random.gauss(0, 0.8)
        noise_hum  = random.gauss(0, 2.0)
        is_spike   = in_spike(t)

        temp     = simulate_temperature(t, noise_temp)
        humidity = simulate_humidity(temp, noise_hum)
        gas_ppm  = simulate_gas_ppm(t, random.gauss(0, 1), spike=is_spike)
        status   = get_status(temp, gas_ppm)

        doc = {
            "timestamp": t,
            "metadata": {
                "device_id": DEVICE_ID,
                "location":  LOCATION,
            },
            "metrics": {
                "temperature": temp,
                "humidity":    humidity,
                "gas_ppm":     gas_ppm,
            },
            "status":         status,
            "trigger_reason": "spike_detected" if is_spike else "periodic",
        }

        telemetry_batch.append(doc)

        # Bulk insert per 500 dokumen
        if len(telemetry_batch) >= 500:
            await db["telemetry_logs"].insert_many(telemetry_batch)
            total_docs += len(telemetry_batch)
            print(f"  ✓ Inserted {total_docs} docs ...")
            telemetry_batch = []

        t += timedelta(seconds=INTERVAL_SEC)

    # Insert sisa
    if telemetry_batch:
        await db["telemetry_logs"].insert_many(telemetry_batch)
        total_docs += len(telemetry_batch)

    print(f"[Seed] ✅ Total telemetry inserted: {total_docs} dokumen")

    # ── Generate incident_logs ─────────────────────────────────
    incidents = []

    for i, (spike_start, duration_min) in enumerate(spike_windows):
        peak_gas = random.randint(2600, 3500)
        peak_temp = round(random.uniform(38.5, 42.0), 1)
        resolved = i < 2  # 2 resolved, 1 masih open

        incident = {
            "timestamp":    spike_start + timedelta(minutes=5),
            "device_id":    DEVICE_ID,
            "location":     LOCATION,
            "severity":     "CRITICAL",
            "peak_gas_ppm": peak_gas,
            "temperature":  peak_temp,
            "humidity":     round(random.uniform(45.0, 70.0), 1),
            "ai_action_plan": (
                f"⚠️ **Rencana Tindakan AI** (Incident #{i+1})\n\n"
                f"Terdeteksi lonjakan gas mencapai {peak_gas} ppm pada {spike_start.strftime('%Y-%m-%d %H:%M')} UTC. "
                f"Suhu ruangan tercatat {peak_temp}°C melebihi ambang batas kritis.\n\n"
                "**Langkah Prioritas:**\n"
                "1. Aktifkan sistem ventilasi darurat segera\n"
                "2. Evakuasi personel dari zona yang terdampak\n"
                "3. Notifikasi tim HSE dan keamanan gedung\n"
                "4. Periksa sumber kebocoran gas di sekitar perangkat\n"
                "5. Lakukan pengukuran manual menggunakan detektor portabel\n\n"
                "**Estimasi Recovery:** 15-30 menit setelah ventilasi aktif."
            ),
            "resolved":     resolved,
        }

        if resolved:
            incident["resolved_at"] = spike_start + timedelta(
                minutes=duration_min + random.randint(10, 40)
            )

        incidents.append(incident)

    await db["incident_logs"].insert_many(incidents)
    print(f"[Seed] ✅ Total incidents inserted: {len(incidents)} "
          f"({sum(1 for i in incidents if i['resolved'])} resolved, "
          f"{sum(1 for i in incidents if not i['resolved'])} open)")

    client.close()
    print("\n[Seed] 🎉 Selesai! Refresh dashboard Anda untuk melihat grafik.")


if __name__ == "__main__":
    asyncio.run(seed(clear_existing=True))
