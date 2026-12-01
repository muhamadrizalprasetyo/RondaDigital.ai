# RondaDigital.ai

Platform pemantauan sensor IIoT berbasis AI secara real-time untuk indikasi gas mudah terbakar dan suhu, dilengkapi dengan Asisten K3 Generatif (Gemini) dan notifikasi darurat otomatis. Pembacaan MQ-2 adalah estimasi berdasarkan kalibrasi LPG, bukan pengukuran metana tersertifikasi.

## Tech Stack

| Layer | Teknologi |
|---|---|
| Frontend | Next.js 15, Tailwind CSS, Recharts |
| Backend | FastAPI, Paho MQTT, Motor (MongoDB Async) |
| AI Engine | Google Gemini 2.0 Flash |
| Database | MongoDB (Time-Series Collection) |
| Broker | Eclipse Mosquitto 2.0 |
| Hardware | ESP32 Wemos D1 R32, Sensor DHT11 & MQ-2 |
| Notifikasi | WhatsApp via Fonnte |

## Fitur Utama

- **Dashboard Real-Time** — Pemantauan telemetri live via Server-Sent Events (SSE)
- **Sistem Peringatan K3** — Deteksi otomatis bahaya berdasarkan ambang batas dinamis
- **Asisten AI K3** — Chat berbasis Gemini dengan konteks data sensor 24 jam terakhir
- **Analitik & Tren** — Grafik statistik harian dan analisis pemeliharaan prediktif
- **Kontrol Perangkat OTA** — Kirim konfigurasi ambang batas ke ESP32 via MQTT
- **Autentikasi JWT** — Login demonstrasi; belum mendukung manajemen akun/RBAC produksi

## Akun Demo (Development Saja)

Akun berikut tertanam di layanan autentikasi untuk pengujian lokal. Jangan gunakan atau mengekspos kredensial ini pada deployment produksi.

| Role | Email | Password |
|---|---|---|
| Operator K3 | operator@rondadigital.ai | password123 |
| Admin | admin@rondadigital.ai | admin123 |

## Cara Menjalankan (Development)

### Quick start (Windows)

Setelah Docker Desktop, `backend/.env`, backend `.venv`, dan `frontend/node_modules` siap, jalankan `start.bat` dari folder project. Skrip akan menyalakan MongoDB/Mosquitto, backend, frontend, lalu membuka halaman login. ESP32 berjalan terpisah: firmware harus sudah di-upload dan board tetap diberi daya.

### Prasyarat
- Node.js 20+
- Python 3.12 (disarankan; dependency Gemini project ini belum kompatibel dengan Python 3.14)
- Docker Desktop (untuk menjalankan MongoDB dan Mosquitto), atau MongoDB Community Server lokal untuk database
- PlatformIO Core (untuk build dan upload firmware)

### 1. Jalankan MongoDB dan Mosquitto
Di folder utama project, jika memakai Docker:
```bash
docker compose up -d mongodb mosquitto
```

MongoDB akan tersedia di `mongodb://127.0.0.1:27017` dengan database `rondadigital`. Hubungkan MongoDB Compass ke URI yang sama. Database dan collection dibuat otomatis saat backend pertama kali berjalan.

Jika MongoDB Community Server sudah berjalan secara lokal, Compass dan backend tetap menggunakan URI `mongodb://127.0.0.1:27017`; Docker tidak diperlukan untuk MongoDB.

Mosquitto pada konfigurasi development menerima koneksi anonim dan mendengarkan pada interface jaringan. Jangan mengekspos broker ke internet atau jaringan yang tidak dipercaya; siapkan autentikasi dan TLS sebelum deployment produksi.

### 2. Backend
Di PowerShell:
```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
python -X utf8 -m uvicorn api:app --reload --host 127.0.0.1 --port 8000
```

Edit `backend/.env` dan ganti `JWT_SECRET` dengan nilai acak privat (contoh: `openssl rand -hex 32`). Backend menolak secret placeholder atau secret yang terlalu pendek. Isi Gemini/Fonnte bila fitur tersebut digunakan.

### 3. Frontend
Di terminal PowerShell lain:
```powershell
cd frontend
npm ci
Copy-Item .env.local.example .env.local
npm run dev
```

Buka `http://localhost:3000`. Dokumentasi API backend tersedia di `http://localhost:8000/docs`.

### Data demo (opsional)
Setelah backend dan MongoDB siap, di terminal backend jalankan `python -X utf8 seed_dummy_data.py` untuk mengisi data dashboard. Script ini menghapus lalu membuat ulang collection telemetry, jadi gunakan hanya untuk database development.

### Firmware (Wemos D1 R32)

Salin `firmware_arduino/RondaDigital/secrets.h.example` menjadi `firmware_arduino/RondaDigital/secrets.h`, lalu isi Wi-Fi dan alamat broker. File rahasia tersebut diabaikan Git.

Untuk firmware, alamat broker harus berupa IP/nama host komputer yang dapat dijangkau Wemos pada jaringan lokal; `localhost` hanya benar untuk backend yang berjalan di komputer broker.

```powershell
cd firmware
pio run --target upload
```

MQ-2 perlu pemanasan dan kalibrasi R0. Nilai `gas_ppm` saat ini hanya estimasi LPG dan tidak boleh diperlakukan sebagai pembacaan metana terkalibrasi atau alat keselamatan tersertifikasi.

### Wiring LED status

| LED | GPIO Wemos D1 R32 | Kondisi |
|---|---:|---|
| Hijau | GPIO25 | Status `NORMAL` |
| Merah | GPIO26 | Status `CRITICAL` |
| Buzzer aktif 3.3V | GPIO27 | Bunyi 3 detik saat masuk `CRITICAL` |

Hubungkan GPIO ke resistor 220–330 Ω lalu anoda LED; katoda LED ke GND. Gunakan resistor terpisah untuk tiap LED. Buzzer aktif 3.3V arus rendah: positif ke GPIO27, negatif ke GND. Gunakan driver transistor untuk buzzer berarus tinggi atau bertegangan 5V. Saat `WARNING` atau sensor belum siap, kedua LED eksternal mati.

## Variabel Lingkungan

### Backend `.env`
```
MONGO_URI=mongodb://127.0.0.1:27017
MONGO_DB=rondadigital
GEMINI_API_KEY=your_gemini_api_key
FONNTE_TOKEN=your_fonnte_api_token
FONNTE_TARGET=your_whatsapp_number_with_country_code
MQTT_BROKER=localhost
MQTT_PORT=1883
FRONTEND_BASE_URL=http://localhost:3000
JWT_SECRET=<secret-acak-minimal-32-karakter>
```

### Notifikasi WhatsApp Critical (Fonnte)

1. Pastikan perangkat WhatsApp di Fonnte berstatus **Connected**.
2. Isi `FONNTE_TOKEN` dengan API token Fonnte dan `FONNTE_TARGET` dengan nomor WhatsApp penerima berformat internasional (`62...`) di `backend/.env`. Jangan masukkan kredensial ke `.env.example` atau commit file `.env`.
3. Pastikan backend MQTT listener dan ESP32 terhubung ke broker yang sama, lalu restart backend setelah mengubah `.env`.
4. Saat status sensor berubah menjadi `CRITICAL` (gas atau suhu melewati ambang), dashboard menerima alert melalui SSE dan backend mengirim pesan WhatsApp lewat Fonnte.

Firmware mengirim alert saat status masuk ke `WARNING` atau `CRITICAL`; pesan WhatsApp hanya dikirim untuk `CRITICAL`. Uji dengan prosedur aman dan jangan sengaja memaparkan sensor ke gas mudah terbakar.

### Frontend `.env.local`
```
NEXT_PUBLIC_API_URL=http://localhost:8000
```

## Lisensi

MIT License — Dibuat oleh Rizal Perdana untuk tugas akhir / proyek K3 IIoT.
