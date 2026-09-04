# RondaDigital.ai

Platform Pemantauan Sensor IIoT berbasis AI secara Real-Time dengan deteksi dini bahaya gas metana dan suhu, dilengkapi dengan Asisten K3 Generatif (Gemini) dan notifikasi darurat otomatis.

## Tech Stack

| Layer | Teknologi |
|---|---|
| Frontend | Next.js 15, Tailwind CSS, Recharts |
| Backend | FastAPI, Paho MQTT, Motor (MongoDB Async) |
| AI Engine | Google Gemini 2.0 Flash |
| Database | MongoDB (Time-Series Collection) |
| Broker | Eclipse Mosquitto 2.0 |
| Hardware | ESP32-S3, Sensor DHT11 & MQ-4 |
| Notifikasi | Telegram Bot API |

## Fitur Utama

- **Dashboard Real-Time** — Pemantauan telemetri live via Server-Sent Events (SSE)
- **Sistem Peringatan K3** — Deteksi otomatis bahaya berdasarkan ambang batas dinamis
- **Asisten AI K3** — Chat berbasis Gemini dengan konteks data sensor 24 jam terakhir
- **Analitik & Tren** — Grafik statistik harian dan analisis pemeliharaan prediktif
- **Kontrol Perangkat OTA** — Kirim konfigurasi ambang batas ke ESP32 via MQTT
- **Autentikasi JWT** — Sistem login berbasis token enterprise

## Kredensial Demo

| Role | Email | Password |
|---|---|---|
| Operator K3 | operator@rondadigital.ai | password123 |
| Admin | admin@rondadigital.ai | admin123 |

## Cara Menjalankan (Development)

### Prasyarat
- Node.js 20+
- Python 3.11+
- MongoDB berjalan di localhost:27017
- Eclipse Mosquitto berjalan di localhost:1883

### Backend
```bash
cd backend
python -m venv .venv
.venv\Scripts\activate      # Windows
pip install -r requirements.txt
# Salin dan isi konfigurasi
copy .env.example .env
python api.py
```

### Frontend
```bash
cd frontend
npm install
# Salin dan isi konfigurasi
copy .env.local.example .env.local
npm run dev
```

### Firmware (ESP32-S3)
```bash
# Buka folder firmware di PlatformIO
# Salin firmware/src/secrets.h.example ke secrets.h
# Isi SSID, password, MQTT broker IP
pio run --target upload
```

## Variabel Lingkungan

### Backend `.env`
```
MONGODB_URI=mongodb://localhost:27017
GEMINI_API_KEY=your_gemini_api_key
TELEGRAM_BOT_TOKEN=your_bot_token
TELEGRAM_CHAT_ID=your_chat_id
MQTT_BROKER=localhost
MQTT_PORT=1883
JWT_SECRET=your-super-secret-key
```

### Frontend `.env.local`
```
NEXT_PUBLIC_API_URL=http://localhost:8000
```

## Lisensi

MIT License — Dibuat oleh Rizal Perdana untuk tugas akhir / proyek K3 IIoT.
