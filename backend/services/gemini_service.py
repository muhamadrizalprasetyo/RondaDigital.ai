# ============================================================
# services/gemini_service.py — Gemini Flash AI Integration
# RondaDigital.ai Backend
# ============================================================
import os
# Fix for Python 3.14 C-extension metaclass compatibility in protobuf
os.environ["PROTOCOL_BUFFERS_PYTHON_IMPLEMENTATION"] = "python"

import asyncio
from dotenv import load_dotenv
import google.generativeai as genai

load_dotenv()

# Keep in sync with the model used by this project's Google Generative AI client.
MODEL_NAME = "gemini-2.0-flash"


def _get_model(system_instruction: str) -> genai.GenerativeModel:
    # Ensure genai is configured with latest API key from env
    key = os.getenv("GEMINI_API_KEY", "")
    if key:
        genai.configure(api_key=key)
    try:
        return genai.GenerativeModel(
            model_name=MODEL_NAME,
            system_instruction=system_instruction,
        )
    except Exception:
        # Fallback to flash-latest
        return genai.GenerativeModel(
            model_name="gemini-flash-latest",
            system_instruction=system_instruction,
        )


# ──────────────────────────────────────────────────────────────
# Automated Incident Action Plan
# Called when a CRITICAL alert is received from MQTT
# ──────────────────────────────────────────────────────────────
async def generate_incident_plan(
    telemetry_array: list[dict],
    current_event: dict | None = None,
) -> str:
    """
    Generate an emergency action plan in Indonesian for a CRITICAL event.
    
    Args:
        telemetry_array: Recent sensor readings.
        current_event: The alert payload that triggered incident handling.
    
    Returns:
        Markdown-formatted action plan string.
    """
    system_instruction = (
        "Kamu adalah asisten keselamatan IIoT. Berikan saran konservatif berdasarkan "
        "data yang tersedia; jangan mengarang pembacaan, mengidentifikasi jenis gas, "
        "atau menyatakan area aman hanya dari data sensor."
    )

    # Format telemetry array as readable table
    rows = []
    for t in telemetry_array[-20:]:  # Last 20 readings max
        rows.append(
            f"- Waktu: {t.get('timestamp', 'N/A')} | "
            f"Suhu: {t.get('temperature', '?')}°C | "
            f"Kelembapan: {t.get('humidity', '?')}% | "
            f"Estimasi LPG MQ-2: {t.get('gas_ppm', '?')} PPM | "
            f"Status: {t.get('status', '?')}"
        )
    data_str = "\n".join(rows) if rows else "Data tidak tersedia."

    current_event = current_event or {}
    gas_readings = [
        reading.get("gas_ppm")
        for reading in telemetry_array
        if isinstance(reading.get("gas_ppm"), (int, float))
    ]
    current_gas = current_event.get("gas_ppm")
    if isinstance(current_gas, (int, float)):
        gas_readings.append(current_gas)
    peak_gas = max(gas_readings, default=0)
    current_reading = (
        f"Status={current_event.get('status', 'UNKNOWN')}; "
        f"pemicu={current_event.get('trigger_reason', 'tidak diketahui')}; "
        f"suhu={current_event.get('temperature', 'tidak tersedia')}°C; "
        f"kelembapan={current_event.get('humidity', 'tidak tersedia')}%; "
        f"estimasi LPG MQ-2={current_event.get('gas_ppm', 'tidak tersedia')} PPM"
    )

    prompt = f"""
Data sensor dari perangkat RondaDigital.ai (10 menit terakhir):

{data_str}

**Event terbaru:** {current_reading}
**Estimasi gas MQ-2 tertinggi pada data yang tersedia:** {peak_gas} PPM (berbasis kurva LPG).

MQ-2 merespons beberapa jenis gas dan angka PPM ini bukan konsentrasi metana terkalibrasi
atau identifikasi jenis gas. Status CRITICAL dapat dipicu oleh gas atau suhu. Jangan
menyatakan bahwa metana melampaui ambang, jangan menyebut area aman berdasarkan angka
ini, dan jangan mengarang sebab. Operator harus mengikuti prosedur K3 setempat serta
memverifikasi indikasi gas dengan detektor yang sesuai dan terkalibrasi.

**Tugas:**
Berikan rencana tindakan ringkas dan berpoin untuk operator lapangan berdasarkan event
terbaru dan nilai suhu/gas yang benar-benar tersedia.
Sertakan:
1. **Penilaian Risiko** — tingkat bahaya saat ini
2. **Langkah Isolasi Segera** — tindakan yang harus dilakukan dalam 5 menit pertama
3. **Prosedur Evakuasi** — jika diperlukan
4. **Langkah Pemulihan** — setelah situasi aman

Format respons dalam Markdown dengan bullet points yang jelas.
"""

    try:
        loop = asyncio.get_event_loop()
        model = _get_model(system_instruction)

        response = await loop.run_in_executor(
            None,
            lambda: model.generate_content(prompt)
        )
        return response.text
    except Exception as e:
        print(f"[Gemini Incident Plan Error] {e}")
        return f"⚠️ Gagal membuat Action Plan otomatis: {e}"


# ──────────────────────────────────────────────────────────────
# Predictive Maintenance Insight
# Called periodically from /api/ai/predictive
# ──────────────────────────────────────────────────────────────
async def generate_predictive_insight(daily_stats: dict) -> str:
    """
    Generate a 3-sentence predictive maintenance insight in Indonesian.
    
    Args:
        daily_stats: Dict with keys: date, temp_min, temp_max, temp_avg,
                     gas_min, gas_max, gas_avg, humidity_avg
    
    Returns:
        3-sentence insight string.
    """
    system_instruction = (
        "Kamu adalah Asisten Pemeliharaan IIoT. Analisa tren data sensor harian dan "
        "berikan wawasan prediktif yang singkat dan relevan dalam Bahasa Indonesia."
    )

    prompt = f"""
Statistik harian sensor RondaDigital.ai:
- Tanggal: {daily_stats.get('date', 'N/A')}
- Suhu: Min={daily_stats.get('temp_min', '?')}°C | Avg={daily_stats.get('temp_avg', '?')}°C | Max={daily_stats.get('temp_max', '?')}°C
- Estimasi LPG MQ-2: Min={daily_stats.get('gas_min', '?')} PPM | Avg={daily_stats.get('gas_avg', '?')} PPM | Max={daily_stats.get('gas_max', '?')} PPM
- Kelembapan Rata-rata: {daily_stats.get('humidity_avg', '?')}%

Nilai MQ-2 adalah estimasi berbasis kurva LPG, bukan metana terkalibrasi atau identifikasi
jenis gas. Jangan menyatakan area aman hanya berdasarkan nilai ini.

Identifikasi tren yang perlu diperhatikan dan berikan wawasan pemeliharaan prediktif 
dalam tepat 3 kalimat dalam Bahasa Indonesia.
"""

    try:
        loop = asyncio.get_event_loop()
        model = _get_model(system_instruction)

        response = await loop.run_in_executor(
            None,
            lambda: model.generate_content(prompt)
        )
        return response.text
    except Exception as e:
        print(f"[Gemini Predictive Error] {e}")
        return "Belum ada rekomendasi prediktif (periksa koneksi API Key Gemini)."


# ──────────────────────────────────────────────────────────────
# Contextual Chat (for /ai-assistant page)
# ──────────────────────────────────────────────────────────────
async def chat_with_context(
    user_message: str,
    telemetry_context: list[dict],
    chat_history: list[dict] | None = None,
) -> str:
    """
    Context-aware chat using last 24h telemetry as system context.
    
    Args:
        user_message: User's question/command
        telemetry_context: Recent telemetry readings
        chat_history: Previous messages in format [{"role": "user"|"model", "parts": ["text"]}]
    
    Returns:
        Assistant response string.
    """
    system_instruction = (
        "Kamu adalah Asisten AI untuk sistem monitoring IIoT RondaDigital.ai. "
        "Jawab dalam Bahasa Indonesia berdasarkan data yang tersedia. Sensor gas MQ-2 "
        "memberikan estimasi berbasis kurva LPG, bukan pengukuran metana terkalibrasi "
        "atau identifikasi jenis gas. Jangan menyatakan area aman hanya berdasarkan "
        "pembacaan ini; jelaskan keterbatasan dan sarankan verifikasi sesuai prosedur K3."
    )

    # Build context summary from last 24h data
    if telemetry_context:
        temps = [
            t["temperature"] for t in telemetry_context
            if isinstance(t.get("temperature"), (int, float))
        ]
        gases = [
            t["gas_ppm"] for t in telemetry_context
            if isinstance(t.get("gas_ppm"), (int, float))
        ]
        latest = telemetry_context[-1] if telemetry_context else {}

        context_str = f"""
=== KONTEKS DATA SENSOR (24 JAM TERAKHIR) ===
Pembacaan terakhir:
  - Suhu: {latest.get('temperature', 'N/A')}°C
  - Kelembapan: {latest.get('humidity', 'N/A')}%
  - Estimasi LPG MQ-2: {latest.get('gas_ppm', 'N/A')} PPM
  - Status: {latest.get('status', 'N/A')}

Ringkasan 24 jam:
  - Suhu: Min={min(temps) if temps else 'N/A'}°C | Max={max(temps) if temps else 'N/A'}°C | Avg={sum(temps)/len(temps):.1f}°C
  - Estimasi LPG MQ-2: Min={min(gases) if gases else 'N/A'} PPM | Max={max(gases) if gases else 'N/A'} PPM | Avg={sum(gases)/len(gases):.0f} PPM
===============================================
"""
    else:
        context_str = "=== KONTEKS DATA SENSOR: Tidak ada data tersedia ==="

    full_prompt = context_str + "\n\n" + user_message

    try:
        loop = asyncio.get_event_loop()
        model = _get_model(system_instruction)

        # Build conversation history for multi-turn chat
        history = chat_history or []
        chat = model.start_chat(history=history)

        response = await loop.run_in_executor(
            None,
            lambda: chat.send_message(full_prompt)
        )
        return response.text
    except Exception as e:
        print(f"[Gemini AI Error] {e}")
        if "API key not valid" in str(e) or "API_KEY_INVALID" in str(e):
            return "⚠️ **Gagal terhubung ke Gemini AI**: API Key di file `backend/.env` tidak valid. Pastikan kamu mengambil API Key yang diawali `AIzaSy...` dari [Google AI Studio](https://aistudio.google.com/app/apikey)."
        return f"⚠️ **Error pada Layanan AI**: {str(e)}"
