# ============================================================
# services/telegram_notifier.py — Telegram Alert Notifications
# RondaDigital.ai Backend
# ============================================================
import os
import asyncio
from datetime import datetime
from dotenv import load_dotenv
from telegram import Bot
from telegram.constants import ParseMode

load_dotenv()

BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN", "")
CHAT_ID   = os.getenv("TELEGRAM_CHAT_ID", "")


async def send_critical_alert(
    device_id: str,
    gas_ppm: int,
    temperature: float,
    humidity: float,
    location: str = "Zone 1",
) -> bool:
    """
    Send a formatted HTML Telegram message on CRITICAL sensor event.
    
    Returns:
        True if message sent successfully, False otherwise.
    """
    if not BOT_TOKEN or not CHAT_ID:
        print("[Telegram] ⚠️  Bot token or chat ID not configured — skipping notification")
        return False

    ts_str = datetime.now().strftime("%d %b %Y, %H:%M:%S WIB")

    # Determine emoji and intensity
    if gas_ppm >= 3000:
        severity_emoji = "🚨🚨🚨"
        severity_label = "SANGAT KRITIS"
    elif gas_ppm >= 2500:
        severity_emoji = "🚨"
        severity_label = "KRITIS"
    else:
        severity_emoji = "⚠️"
        severity_label = "PERINGATAN"

    message = (
        f"{severity_emoji} <b>ALERT RONDADIGITAL.AI</b> {severity_emoji}\n"
        f"━━━━━━━━━━━━━━━━━━━━━━━\n"
        f"📍 <b>Lokasi:</b> {location}\n"
        f"🔧 <b>Perangkat:</b> <code>{device_id}</code>\n"
        f"🕐 <b>Waktu:</b> {ts_str}\n"
        f"━━━━━━━━━━━━━━━━━━━━━━━\n"
        f"📊 <b>Data Sensor:</b>\n"
        f"  • 🌡️ Suhu: <b>{temperature:.1f}°C</b>\n"
        f"  • 💧 Kelembapan: <b>{humidity:.0f}%</b>\n"
        f"  • ☁️ Gas Metana: <b>{gas_ppm} PPM</b>\n"
        f"━━━━━━━━━━━━━━━━━━━━━━━\n"
        f"🔴 Status: <b>{severity_label}</b>\n\n"
        f"⚡ <i>Periksa dashboard untuk rencana tindakan darurat dari AI.</i>\n"
        f"<a href='http://localhost:3000/alerts'>📱 Buka Dashboard Alerts</a>"
    )

    try:
        bot = Bot(token=BOT_TOKEN)
        await bot.send_message(
            chat_id=CHAT_ID,
            text=message,
            parse_mode=ParseMode.HTML,
            disable_web_page_preview=True,
        )
        print(f"[Telegram] ✅ Critical alert sent for {device_id} ({gas_ppm} PPM)")
        return True
    except Exception as e:
        print(f"[Telegram] ❌ Failed to send alert: {e}")
        return False


async def send_resolution_notification(
    device_id: str,
    incident_id: str,
    resolved_by: str = "Operator",
) -> bool:
    """
    Send a resolution notification when an incident is marked as resolved.
    """
    if not BOT_TOKEN or not CHAT_ID:
        return False

    ts_str = datetime.now().strftime("%d %b %Y, %H:%M:%S WIB")
    message = (
        f"✅ <b>INSIDEN TERSELESAIKAN</b>\n"
        f"━━━━━━━━━━━━━━━━━━━━━━━\n"
        f"🔧 <b>Perangkat:</b> <code>{device_id}</code>\n"
        f"🆔 <b>ID Insiden:</b> <code>{incident_id}</code>\n"
        f"👤 <b>Diselesaikan oleh:</b> {resolved_by}\n"
        f"🕐 <b>Waktu:</b> {ts_str}\n"
        f"━━━━━━━━━━━━━━━━━━━━━━━\n"
        f"Situasi telah dinyatakan aman. Sistem kembali normal."
    )

    try:
        bot = Bot(token=BOT_TOKEN)
        await bot.send_message(
            chat_id=CHAT_ID,
            text=message,
            parse_mode=ParseMode.HTML,
        )
        return True
    except Exception as e:
        print(f"[Telegram] ❌ Failed to send resolution: {e}")
        return False
