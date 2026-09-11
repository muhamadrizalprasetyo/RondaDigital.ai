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

# Default to gemini-3.6-flash for fast, accurate responses
MODEL_NAME = "gemini-3.6-flash"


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
async def generate_incident_plan(telemetry_array: list[dict]) -> str:
    """
    Generate an emergency action plan in Indonesian for a CRITICAL event.
    
    Args:
        telemetry_array: Last ~10 minutes of telemetry dicts with
                         keys: temperature, humidity, gas_ppm, status, timestamp
    
    Returns:
        Markdown-formatted action plan string.
    """
    system_instruction = (
        "Kamu adalah Pakar Keselamatan IIoT. Analisa data sensor kritis dari sistem "
        "RondaDigital.ai dan berikan respons yang profesional, terstruktur, dan actionable."
    )

    # Format telemetry array as readable table
    rows = []
    for t in telemetry_array[-20:]:  # Last 20 readings max
        rows.append(
            f"- Waktu: {t.get('timestamp', 'N/A')} | "
            f"Suhu: {t.get('temperature', '?')}°C | "
            f"Kelembapan: {t.get('humidity', '?')}% | "
            f"Gas: {t.get('gas_ppm', '?')} PPM | "
            f"Status: {t.get('status', '?')}"
        )
    data_str = "\n".join(rows) if rows else "Data tidak tersedia."

    peak_gas = max((t.get("gas_ppm", 0) for t in telemetry_array), default=0)

    prompt = f"""
Data sensor dari perangkat RondaDigital.ai (10 menit terakhir):

{data_str}

**Situasi:** Konsentrasi gas metana telah melampaui {peak_gas} PPM (Ambang KRITIS: 2500 PPM).

**Tugas:**
Berikan rencana tindakan darurat yang ringkas dan berpoin untuk operator lapangan. 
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
- Gas Metana: Min={daily_stats.get('gas_min', '?')} PPM | Avg={daily_stats.get('gas_avg', '?')} PPM | Max={daily_stats.get('gas_max', '?')} PPM
- Kelembapan Rata-rata: {daily_stats.get('humidity_avg', '?')}%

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
        "Kamu memiliki akses ke data sensor real-time dan historis. "
        "Jawab pertanyaan operator dengan jelas, akurat, dan dalam Bahasa Indonesia. "
        "Jika ada anomali dalam data, sebutkan secara proaktif."
    )

    # Build context summary from last 24h data
    if telemetry_context:
        temps  = [t.get("temperature", 0) for t in telemetry_context if t.get("temperature")]
        gases  = [t.get("gas_ppm", 0)     for t in telemetry_context if t.get("gas_ppm")]
        latest = telemetry_context[-1] if telemetry_context else {}

        context_str = f"""
=== KONTEKS DATA SENSOR (24 JAM TERAKHIR) ===
Pembacaan terakhir:
  - Suhu: {latest.get('temperature', 'N/A')}°C
  - Kelembapan: {latest.get('humidity', 'N/A')}%
  - Gas PPM: {latest.get('gas_ppm', 'N/A')} PPM
  - Status: {latest.get('status', 'N/A')}

Ringkasan 24 jam:
  - Suhu: Min={min(temps) if temps else 'N/A'}°C | Max={max(temps) if temps else 'N/A'}°C | Avg={sum(temps)/len(temps):.1f}°C
  - Gas: Min={min(gases) if gases else 'N/A'} PPM | Max={max(gases) if gases else 'N/A'} PPM | Avg={sum(gases)/len(gases):.0f} PPM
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
