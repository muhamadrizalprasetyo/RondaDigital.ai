import os
from datetime import datetime, timedelta, timezone

import httpx
from dotenv import load_dotenv

load_dotenv()

FONNTE_API_URL = "https://api.fonnte.com/send"
FONNTE_TOKEN = os.getenv("FONNTE_TOKEN", "")
FONNTE_TARGET = os.getenv("FONNTE_TARGET", "")
FRONTEND_BASE_URL = os.getenv("FRONTEND_BASE_URL", "http://localhost:3000").rstrip("/")


async def _send_whatsapp(message: str) -> bool:
    if not FONNTE_TOKEN or not FONNTE_TARGET:
        print("[Fonnte] Token atau target belum dikonfigurasi.")
        return False

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.post(
                FONNTE_API_URL,
                headers={"Authorization": FONNTE_TOKEN},
                data={"target": FONNTE_TARGET, "message": message},
            )
            response.raise_for_status()
            result = response.json()
    except httpx.HTTPError as error:
        status = error.response.status_code if isinstance(error, httpx.HTTPStatusError) else "network"
        print(f"[Fonnte] Pengiriman gagal ({status}).")
        return False
    except ValueError:
        print("[Fonnte] Respons API tidak valid.")
        return False

    if not isinstance(result, dict) or result.get("status") is not True:
        print("[Fonnte] API menolak pengiriman pesan.")
        return False

    return True


def _wib_timestamp() -> str:
    return datetime.now(timezone(timedelta(hours=7))).strftime("%d %b %Y, %H:%M:%S WIB")


async def send_critical_alert(
    device_id: str,
    gas_ppm: int,
    temperature: float,
    humidity: float,
    location: str = "Sekretariat HMTI",
    trigger_reason: str = "critical_threshold",
) -> bool:
    message = (
        f"🚨 ALERT RONDADIGITAL.AI\n"
        f"Lokasi: {location or 'Tidak diketahui'}\n"
        f"Perangkat: {device_id or 'unknown'}\n"
        f"Pemicu: {trigger_reason or 'critical_threshold'}\n"
        f"Waktu: {_wib_timestamp()}\n"
        f"Suhu: {temperature:.1f}°C | Kelembapan: {humidity:.0f}%\n"
        f"Estimasi LPG MQ-2: {gas_ppm} PPM\n"
        f"Status: KRITIS\n"
        f"MQ-2 bukan sensor metana terkalibrasi. Verifikasi sesuai prosedur K3.\n"
        f"Dashboard: {FRONTEND_BASE_URL}/alerts"
    )
    sent = await _send_whatsapp(message)
    if sent:
        print(f"[Fonnte] Alert terkirim untuk {device_id}.")
    return sent


async def send_resolution_notification(
    device_id: str,
    incident_id: str,
    resolved_by: str = "Operator",
) -> bool:
    message = (
        f"✅ INSIDEN TERSELESAIKAN\n"
        f"Perangkat: {device_id}\n"
        f"ID insiden: {incident_id}\n"
        f"Diselesaikan oleh: {resolved_by}\n"
        f"Waktu: {_wib_timestamp()}"
    )
    return await _send_whatsapp(message)
