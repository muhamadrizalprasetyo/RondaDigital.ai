# RondaDigital.ai — Blueprint dan Catatan Sistem Lengkap

Dokumen ini merupakan catatan teknis menyeluruh untuk pengembangan, pengujian, presentasi, dan pemeliharaan sistem RondaDigital.ai.

## 1. Ringkasan Sistem

RondaDigital.ai adalah sistem monitoring keselamatan kerja berbasis Internet of Things yang memantau suhu, kelembapan, dan konsentrasi gas secara real-time. Data dikirim oleh ESP32 melalui MQTT, diproses oleh backend FastAPI, disimpan di MongoDB, ditampilkan melalui Next.js, dan dianalisis menggunakan Gemini AI. Peringatan kritis dapat dikirim ke WhatsApp melalui Fonnte.

Tujuan utama:

- Mendeteksi kondisi lingkungan berbahaya lebih cepat.
- Menyediakan dashboard telemetri real-time.
- Menyimpan riwayat sensor dan insiden.
- Memberikan rencana tindakan darurat berbasis AI.
- Mendukung pengaturan ambang batas perangkat secara jarak jauh.
- Menyediakan data untuk analitik dan pemeliharaan prediktif.

## 2. Arsitektur Sistem

```mermaid
flowchart LR
    A["Sensor MQ-2<br/>DHT11"] --> B["ESP32 Wemos D1 R32"]
    B -->|Wi-Fi / MQTT 1883| C["Mosquitto Broker"]
    C --> D["FastAPI Backend"]
    D --> E["MongoDB"]
    D --> F["Server-Sent Events"]
    F --> G["Next.js Dashboard"]
    D --> H["Gemini AI"]
    D --> I["Fonnte WhatsApp API"]
    G -->|REST API| D
```

Komponen utama:

| Komponen | Teknologi | Peran |
|---|---|---|
| Sensor edge | MQ-2, DHT11 | Membaca gas, suhu, kelembapan |
| Perangkat edge | ESP32 Wemos D1 R32 | Mengolah sensor dan mengirim MQTT |
| Broker | Eclipse Mosquitto | Menyalurkan telemetri, alert, status, dan config |
| Backend | Python, FastAPI, Uvicorn | REST API, MQTT listener, alert router |
| Database | MongoDB 9.x / 7.x | Penyimpanan telemetry dan incident |
| Frontend | Next.js 16, React 19 | Dashboard, analytics, devices, alerts, AI chat |
| AI | Google Gemini | Analisis kritis, prediktif, dan chat konteks |
| Notifikasi | Fonnte WhatsApp API | Peringatan dan penyelesaian insiden |
| Pembuatan laporan | ReportLab | Dokumentasi/PDF blueprint |

## 3. Alur Data

### 3.1 Startup sistem

1. MongoDB dijalankan.
2. Mosquitto mendengar port MQTT `1883`.
3. Backend FastAPI memulai koleksi MongoDB.
4. Backend membuat MQTT subscriber dan publisher.
5. Backend berlangganan topik `rondadigital/zone1/#`.
6. Frontend Next.js dimuat.
7. Pengguna login dan membuka dashboard.

### 3.2 Pengiriman telemetri

1. ESP32 membaca DHT11 dan MQ-2.
2. Nilai diproses menjadi suhu, kelembapan, dan PPM gas.
3. Status dihitung sebagai `NORMAL`, `WARNING`, atau `CRITICAL`.
4. ESP32 mempublikasikan JSON ke `rondadigital/zone1/telemetry`.
5. Backend menerima dan menyimpan payload ke `telemetry_logs`.
6. Backend mengirim pembaruan ke dashboard melalui SSE.

### 3.3 Peringatan kritis

1. ESP32 mendeteksi gas atau suhu melewati ambang kritis.
2. ESP32 mempublikasikan alert ke `rondadigital/zone1/alerts`.
3. Backend mengambil riwayat sensor sepuluh menit terakhir.
4. Backend membuat rencana tindakan darurat menggunakan Gemini.
5. Backend mengirim alert WhatsApp melalui Fonnte.
6. Backend menyimpan incident pada `incident_logs`.
7. Operator dapat menandai incident sebagai selesai di dashboard.

## 4. Wiring Firmware

Board aktif: **ESP32 Wemos D1 R32**.

| Fungsi | Komponen | Pin board |
|---|---|---|
| Baca suhu/kelembapan | DHT11 DATA | GPIO14 |
| Baca gas analog | MQ-2 AO | GPIO39 |
| Indikator Wi-Fi/MQTT | LED onboard | GPIO2 |
| LED hijau | Anoda melalui resistor 220–330 Ω | GPIO25 |
| LED merah | Anoda melalui resistor 220–330 Ω | GPIO26 |
| Buzzer aktif 3.3V | Positif | GPIO27 |

Koneksi umum:

| Komponen | VCC | GND | Sinyal |
|---|---|---|---|
| DHT11 | 3.3V | GND | GPIO14 |
| MQ-2 module | 3.3V atau 5V sesuai modul | GND | GPIO39 |
| LED hijau dan merah | GPIO board melalui resistor masing-masing | GND bersama | GPIO25 dan GPIO26 |
| Buzzer aktif 3.3V arus rendah | GPIO27 | GND bersama | — |

LED hijau menyala pada status `NORMAL`; LED merah hanya pada `CRITICAL`. Buzzer berbunyi 3 detik saat status masuk `CRITICAL`. Kedua LED mati pada `WARNING` atau `UNKNOWN`.

Catatan:

- GPIO39 merupakan pin input-only dan tidak boleh digunakan sebagai output.
- Setiap LED wajib memakai resistor seri 220–330 Ω; jangan sambungkan LED langsung ke GPIO.
- Gunakan driver transistor untuk buzzer berarus tinggi atau bertegangan 5V; jangan hubungkan langsung ke GPIO.
- DHT11 sebaiknya ditambahkan resistor pull-up 10kΩ antara VCC dan DATA.
- Jangan memberikan sinyal 5V langsung ke GPIO39; AO MQ-2 harus tetap dalam batas ADC ESP32.
- MQ-2 memerlukan pemanasan sekitar dua hingga lima menit.
- R0 MQ-2 harus dikalibrasi pada udara bersih sebelum nilai PPM dianggap akurat.

## 5. Konfigurasi MQTT dan Payload

Broker development:

```text
MQTT_BROKER = localhost
MQTT_PORT = 1883
```

Untuk Wemos, isi `RD_MQTT_BROKER` dengan IP LAN komputer yang menjalankan Mosquitto; `localhost` pada firmware menunjuk ke board itu sendiri.

Topik:

| Topik | Arah | Fungsi |
|---|---|---|
| `rondadigital/zone1/telemetry` | ESP32 -> Backend | Data sensor |
| `rondadigital/zone1/alerts` | ESP32 -> Backend | Peringatan |
| `rondadigital/zone1/status` | ESP32 -> Backend | Status online/offline |
| `rondadigital/zone1/config` | Backend -> ESP32 | Perubahan ambang batas |

Contoh telemetri:

```json
{
  "device_id": "esp32-zone1",
  "location": "Sekretariat HMTI",
  "temperature": 31.4,
  "humidity": 62.0,
  "gas_ppm": 820,
  "status": "NORMAL",
  "trigger_reason": "heartbeat"
}
```

Contoh config OTA:

```json
{
  "gas_warning_ppm": 1500,
  "gas_critical_ppm": 2500,
  "temp_warning_c": 35.0,
  "temp_critical_c": 40.0,
  "update_interval_sec": 10
}
```

## 6. Ambang Bahaya

Nilai bawaan firmware dan backend:

| Parameter | Batas warning | Batas critical |
|---|---:|---:|
| Gas | 1500 PPM | 2500 PPM |
| Suhu | 35°C | 40°C |

Klasifikasi:

- `NORMAL`: gas dan suhu di bawah batas warning.
- `WARNING`: gas atau suhu mencapai batas warning.
- `CRITICAL`: gas atau suhu mencapai batas critical.

Ambang dapat diperbarui melalui halaman Devices atau endpoint `/api/config`. Konfigurasi disimpan pada koleksi `system_config` dan diterbitkan sebagai retained MQTT message; jika broker terputus, API melaporkan status `pending` dan menerbitkannya kembali setelah tersambung.

MQ-2 merespons beberapa gas dan sketsa menggunakan kurva estimasi LPG. Nilai `gas_ppm` bukan pembacaan metana terkalibrasi dan tidak boleh dipakai sebagai alat keselamatan tersertifikasi.

## 7. Struktur Database MongoDB

Database: `rondadigital`

### 7.1 `telemetry_logs`

Time-series collection.

```json
{
  "timestamp": "2026-11-23T03:33:44.298Z",
  "metadata": {
    "device_id": "esp32-zone1",
    "location": "Sekretariat HMTI"
  },
  "metrics": {
    "temperature": 31.4,
    "humidity": 62.0,
    "gas_ppm": 820
  },
  "status": "NORMAL",
  "trigger_reason": "heartbeat"
}
```

Retention bawaan: 90 hari.

### 7.2 `incident_logs`

```json
{
  "timestamp": "2026-11-23T03:33:44.298Z",
  "device_id": "esp32-zone1",
  "location": "Sekretariat HMTI",
  "severity": "CRITICAL",
  "peak_gas_ppm": 2800,
  "trigger_reason": "gas_critical+temperature_warning",
  "temperature": 41.2,
  "humidity": 55,
  "ai_action_plan": "Rencana tindakan dalam Markdown",
  "resolved": false,
  "resolved_at": null
}
```

## 8. API Backend

Base URL development:

```text
http://127.0.0.1:8000
```

Dokumentasi Swagger:

```text
http://127.0.0.1:8000/docs
```

Daftar endpoint utama:

| Method | Endpoint | Fungsi |
|---|---|---|
| POST | `/api/auth/login` | Login dan pembuatan JWT |
| GET | `/api/auth/me` | Verifikasi token |
| GET | `/api/stream` | Real-time SSE telemetry |
| GET | `/api/telemetry` | Riwayat telemetri |
| GET | `/api/telemetry/daily-stats` | Statistik harian |
| GET | `/api/incidents` | Daftar insiden |
| PATCH | `/api/incidents/{id}/resolve` | Menyelesaikan insiden |
| POST | `/api/config` | Mengirim config ke ESP32 via MQTT |
| GET | `/api/config/current` | Membaca config aktif |
| GET | `/api/ai/predictive` | Insight pemeliharaan prediktif |
| POST | `/api/ai/chat` | Chat AI dengan konteks sensor |
| GET | `/health` | Health backend |

## 9. Autentikasi

Backend memakai JWT HS256 dengan masa berlaku 24 jam. Kredensial demo saat ini tersimpan sebagai mock data di backend, bukan database.

| Role | Email | Password |
|---|---|---|
| Operator K3 | `operator@rondadigital.ai` | `password123` |
| Admin | `admin@rondadigital.ai` | `admin123` |

Catatan keamanan:

- Password saat ini hanya di-hash SHA-256 di `auth_service.py`.
- Untuk produksi, gunakan password hashing modern seperti Argon2 atau bcrypt.
- Akun sebaiknya disimpan di MongoDB.
- JWT secret dan API key tidak boleh dipublikasikan.
- `.env` tidak boleh dikomit ke repository.
- MQTT sebaiknya memakai autentikasi dan TLS pada deployment produksi.

## 10. Halaman Frontend

| Route | Fungsi |
|---|---|
| `/login` | Login pengguna |
| `/dashboard` | Monitoring real-time dan status sensor |
| `/analytics` | Grafik harian dan insight AI |
| `/alerts` | Riwayat insiden dan penyelesaian |
| `/devices` | Pengaturan ambang dan konfigurasi perangkat |
| `/ai-assistant` | Chat berbasis data telemetri |
| `/settings` | Informasi sistem dan batasan fitur pengaturan; manajemen pengguna belum tersedia |

Dashboard memperoleh data awal lewat REST dan pembaruan langsung melalui SSE.

## 11. Firmware Edge

Kode Arduino yang digunakan saat ini berada pada:

```text
firmware_arduino/RondaDigital/RondaDigital.ino
```

Fitur firmware:

- Koneksi Wi-Fi dengan retry.
- Koneksi MQTT dengan retry.
- Pembacaan DHT11.
- Pembacaan dan konversi ADC MQ-2.
- Klasifikasi status sensor.
- Publishing telemetri berkala dan berbasis perubahan nilai.
- Publishing alert.
- Konfigurasi threshold melalui MQTT.
- Last Will and Testament untuk status offline.
- Buffer telemetry dan alert terpisah pada LittleFS saat offline; pengiriman dicoba kembali setelah MQTT tersambung.
- LED hijau untuk `NORMAL` dan LED merah untuk `CRITICAL`.

Port Serial: `115200 baud`.

Log penting:

- `[WiFi] Terhubung`
- `[MQTT] Terhubung`
- `[MQTT] Menghubungkan`
- `[FS] Telemetri disimpan`
- `[RondaDigital] Boot selesai`

## 12. Cara Menjalankan Lokal

Gunakan [start.bat](start.bat) dari folder root.

Saat dijalankan, launcher:

1. Meminta hak administrator.
2. Menjalankan service MongoDB.
3. Menjalankan service Mosquitto.
4. Menjalankan backend FastAPI.
5. Menjalankan frontend Next.js.
6. Membuka halaman login.

Alamat akses:

| Layanan | URL |
|---|---|
| Frontend | `http://127.0.0.1:3000` |
| Login | `http://127.0.0.1:3000/login` |
| Backend | `http://127.0.0.1:8000` |
| API Docs | `http://127.0.0.1:8000/docs` |
| MQTT | `localhost:1883` (backend); gunakan IP LAN host pada firmware |
| MongoDB | `127.0.0.1:27017` |

Startup manual:

```bat
cd backend
.venv\Scripts\python.exe -X utf8 -m uvicorn api:app --reload --host 127.0.0.1 --port 8000
```

```bat
cd frontend
npm run dev -- --hostname 127.0.0.1 --port 3000
```

Isi data demo:

```bat
cd backend
.venv\Scripts\python.exe -X utf8 seed_dummy_data.py
```

## 13. Variabel Lingkungan

### Backend `.env`

```text
MONGO_URI=mongodb://127.0.0.1:27017
MONGO_DB=rondadigital
MQTT_BROKER=localhost
MQTT_PORT=1883
FRONTEND_BASE_URL=http://localhost:3000
GEMINI_API_KEY=<api-key>
FONNTE_TOKEN=<api-token>
FONNTE_TARGET=<nomor-whatsapp>
JWT_SECRET=<secret-acak>
```

### Frontend `.env.local`

```text
NEXT_PUBLIC_API_URL=http://localhost:8000
```

## 14. Troubleshooting

### ESP32 terus menampilkan titik pada MQTT

Penyebab kemungkinan:

- Mosquitto tidak berjalan.
- Port `1883` tertutup firewall.
- IP broker tidak sesuai.
- ESP32 dan PC berada pada jaringan Wi-Fi berbeda.
- Konfigurasi Mosquitto hanya mendengar loopback.

Solusi:

1. Jalankan `start.bat`.
2. Pastikan Mosquitto mendengar `0.0.0.0:1883`.
3. Pastikan `RD_MQTT_BROKER` pada `secrets.h` mengarah ke IP LAN host komputer saat ini.
4. Pastikan ESP32 terhubung ke SSID yang sama.
5. Pastikan firewall menerima port TCP `1883`.
6. Upload ulang dan tekan reset.

### DHT11 menghasilkan NaN

- Cek pin DATA pada GPIO14.
- Tambahkan pull-up 10kΩ.
- Pastikan kabel pendek.
- Pastikan sensor mendapat supply stabil 3.3V.
- Ganti sensor atau percobaan modul jika tetap.

### Nilai gas selalu nol atau tidak wajar

- Konfirmasi MQ-2 terpasang pada GPIO39.
- Lakukan pemanasan sensor.
- Kalibrasi R0 pada udara bersih.
- Jangan memasukkan tegangan 5V ke GPIO39.
- Periksa perbandingan ADC 12-bit dan attenuasi.

### Dashboard kosong

1. Jalankan backend.
2. Pastikan MongoDB aktif.
3. Jalankan seed data dummy.
4. Cek endpoint `/api/telemetry`.
5. Refresh dashboard setelah backend menyelesaikan startup.

### Backend tidak terhubung MQTT

- Cek `MQTT_BROKER` pada `.env`.
- Jalankan Mosquitto.
- Cek port `1883`.
- Jalankan ulang backend setelah broker aktif.

### AI tidak menghasilkan jawaban

- Isi API key Gemini yang valid pada `.env`.
- Jangan menaruh placeholder sebagai API key.
- Periksa koneksi internet backend.
- Periksa log backend untuk pesan API/model.

## 15. Validasi dan Pengujian

Urutan pengujian lengkap:

1. Login Operator dan Admin.
2. Cek `/health` backend.
3. Cek port MongoDB, Mosquitto, backend, dan frontend.
4. Cek ESP32 terhubung Wi-Fi.
5. Cek ESP32 terhubung MQTT.
6. Cek log backend menerima topik telemetry.
7. Cek dashboard menerima pembaruan SSE.
8. Cek data masuk ke MongoDB.
9. Uji perubahan ambang dari halaman Devices.
10. Uji kondisi WARNING.
11. Uji kondisi CRITICAL.
12. Cek pembuatan incident.
13. Cek WhatsApp alert Fonnte.
14. Cek penyelesaian incident.
15. Cek AI predictive dan chat assistant.
16. Restart sistem dan pastikan startup konsisten.

## 16. Pembatasan Sistem Saat Ini

- Autentikasi demo masih mock in-memory.
- JWT secret perlu disesuaikan untuk deployment.
- Config OTA aktif bersifat in-memory.
- MQTT development tidak memakai username/password/TLS.
- Sensor gas belum sepenuhnya dikalibrasi dengan lingkungan nyata.
- Gemini bergantung pada API key dan konektivitas eksternal.
- WhatsApp tidak aktif jika token/target Fonnte belum diisi.
- Tidak semua notifikasi/telemetry memiliki deduplikasi incident.
- Firmware dan backend perlu diuji pada waktu offline/reconnect.

## 17. Pengembangan Lanjutan yang Direkomendasikan

- Pindahkan akun dan password ke MongoDB dengan password hashing modern.
- Simpan konfigurasi perangkat ke database.
- Tambahkan pembaruan OTA signed firmware.
- Tambahkan role-based authorization pada setiap endpoint sensitif.
- Aktifkan autentikasi Mosquitto dan TLS.
- Tambahkan dashboard kesehatan broker/perangkat.
- Tambahkan kalibrasi MQ-2 dan proses warm-up jelas.
- Simpan audit log operator.
- Tambahkan graceful reconnect/backoff untuk Wi-Fi dan MQTT.
- Tambahkan pengujian unit, integrasi, dan end-to-end.
- Tambahkan monitoring Docker untuk lingkungan lebih konsisten.
- Tambahkan konfigurasi perangkat untuk multi-zone, bukan hanya zone1.

## 18. Ringkasan untuk Presentasi

RondaDigital.ai merupakan sistem pemantauan K3 berbasis IoT dan AI. ESP32 membaca DHT11 dan MQ-2, mengirimkan data ke Mosquitto melalui MQTT, backend FastAPI menyimpan data ke MongoDB dan melakukan streaming ke Next.js. Saat terdeteksi status kritis, Gemini menghasilkan rencana tindakan darurat dan backend mengirimkan notifikasi WhatsApp melalui Fonnte. Sistem menyediakan dashboard real-time, riwayat insiden, konfigurasi ambang jarak jauh, analitik tren, dan asisten AI berbasis data sensor.
