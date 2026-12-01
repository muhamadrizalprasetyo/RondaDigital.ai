# RondaDigital.ai — Catatan Route dan API Lengkap

Dokumen ini mencatat seluruh route halaman Next.js, endpoint REST FastAPI, Server-Sent Events, serta topik MQTT yang digunakan sistem.

## 1. Informasi Dasar

| Layanan | Alamat development |
|---|---|
| Frontend Next.js | `http://127.0.0.1:3000` |
| Backend FastAPI | `http://127.0.0.1:8000` |
| Swagger/OpenAPI | `http://127.0.0.1:8000/docs` |
| OpenAPI JSON | `http://127.0.0.1:8000/openapi.json` |
| Mosquitto MQTT (backend lokal) | `127.0.0.1:1883` |
| MongoDB | `mongodb://127.0.0.1:27017` |

Firmware Wemos harus memakai IP/nama host komputer yang menjalankan broker dan dapat dijangkau di LAN, bukan `localhost`. Broker pada konfigurasi development menerima koneksi anonim; jangan diekspos ke jaringan tidak tepercaya.

Base URL frontend diatur melalui:

```text
frontend/.env.local
NEXT_PUBLIC_API_URL=http://localhost:8000
```

Default API URL pada frontend adalah `http://localhost:8000`.

---

# 2. Route Frontend Next.js

## 2.1 `/`

Route root.

- File: `frontend/app/page.tsx`
- Perilaku: redirect permanen aplikasi ke `/dashboard`.
- Setelah redirect, `LayoutWrapper` memeriksa session login.
- Jika belum login, pengguna diarahkan ke `/login`.
- Jika sudah login, pengguna tetap masuk ke `/dashboard`.

---

## 2.2 `/login`

Halaman autentikasi.

- File: `frontend/app/login/page.tsx`
- Tidak memakai sidebar.
- Memanggil `POST /api/auth/login`.
- Saat berhasil menyimpan token dan profil ke:
  - `localStorage.ronda_token`
  - `localStorage.ronda_user`
  - Cookie `ronda_token`
- Setelah login sukses redirect ke `/dashboard`.

API yang dipanggil:

```http
POST /api/auth/login
Content-Type: application/json
```

Request body:

```json
{
  "email": "operator@rondadigital.ai",
  "password": "password123"
}
```

Kredensial demo:

| Role | Email | Password |
|---|---|---|
| Operator | `operator@rondadigital.ai` | `password123` |
| Admin | `admin@rondadigital.ai` | `admin123` |

---

## 2.3 `/dashboard`

Halaman monitoring real-time.

- File: `frontend/app/dashboard/page.tsx`
- Memanggil `GET /api/config/current`.
- Memanggil `GET /api/telemetry?limit=60`.
- Membuka koneksi `GET /api/stream`.
- SSE diperbarui ulang otomatis setiap lima detik jika terputus.
- Membentuk grafik suhu, kelembapan, dan gas PPM dari pesan `telemetry`.
- Status menjadi `UNKNOWN` ketika data belum tersedia atau lebih lama dari 60 detik.
- Koneksi SSE mengirim token JWT sebagai bearer token.

API/SSE yang dipakai:

```http
GET /api/config/current
GET /api/telemetry?limit=60
GET /api/stream (Authorization: Bearer <JWT>)
```

---

## 2.4 `/analytics`

Halaman analitik dan riwayat tren.

- File: `frontend/app/analytics/page.tsx`
- Mendukung parameter:
  - `deviceId`
  - `days`
- Mengambil statistik harian.
- Memanggil Gemini untuk insight prediktif.

API yang dipanggil:

```http
GET /api/telemetry/daily-stats?device_id=esp32-zone1&days=7
GET /api/ai/predictive?device_id=esp32-zone1
```

---

## 2.5 `/alerts`

Halaman riwayat peringatan dan insiden.

- File: `frontend/app/alerts/page.tsx`
- Filter tersedia:
  - Semua incident
  - Incident belum selesai
  - Incident selesai
- Memuat telemetri sekitar insiden terpilih dari minus 10 menit sampai plus 2 menit.
- Menandai incident sebagai selesai.

API yang dipanggil:

```http
GET /api/incidents
GET /api/incidents?resolved=false
GET /api/incidents?resolved=true
GET /api/telemetry?device_id=esp32-zone1&from=<ISO8601>&to=<ISO8601>&limit=200
PATCH /api/incidents/{incident_id}/resolve
```

---

## 2.6 `/devices`

Halaman kontrol perangkat dan ambang batas.

- File: `frontend/app/devices/page.tsx`
- Memuat konfigurasi aktif.
- Mengubah ambang sensor dan interval telemetry; konfigurasi disimpan MongoDB lalu diterbitkan melalui MQTT.
- Tombol reset mengembalikan konfigurasi bawaan.

API yang dipanggil:

```http
GET /api/config/current
POST /api/config
```

---

## 2.7 `/ai-assistant`

Halaman chat keselamatan berbasis Gemini.

- File: `frontend/app/ai-assistant/page.tsx`
- Mengirim pesan operator.
- Mengirim `chat_history` untuk percakapan berkelanjutan.
- Backend menambahkan konteks telemetri 24 jam terakhir.

API yang dipanggil:

```http
POST /api/ai/chat
Content-Type: application/json
```

---

## 2.8 `/settings`

Halaman informasi sistem dan status fitur pengaturan.

- File: `frontend/app/settings/page.tsx`
- Informasi sistem bersifat statis dan tidak memiliki pemanggilan API.
- Kredensial Fonnte dikonfigurasi melalui `FONNTE_TOKEN` dan `FONNTE_TARGET` pada `backend/.env`.
- `FRONTEND_BASE_URL` menentukan alamat dashboard pada tautan notifikasi WhatsApp.
- Manajemen akun/RBAC belum tersedia; tab pengguna menjelaskan batasan ini dan tidak menampilkan daftar akun simulasi.

---

## 2.9 `/reports`

Laporan ringkasan telemetri dan insiden.

- File: `frontend/app/reports/page.tsx`
- Filter berdasarkan perangkat dan rentang 7–90 hari.
- Ekspor statistik harian ke CSV.
- Menggunakan data telemetri dan insiden tersimpan.

API: `GET /api/reports?device_id=<id>&days=7`

## 2.10 `/zones`

Mengelola zona operasional dan mengaitkan perangkat.

- File: `frontend/app/zones/page.tsx`
- Data zona disimpan pada koleksi MongoDB `zones`.
- Perangkat yang tersedia berasal dari telemetri dan zona tersimpan.

API: `GET/POST /api/zones`, `PATCH/DELETE /api/zones/{zone_id}`

## 2.11 `/maintenance`

Mengelola jadwal pemeliharaan sensor.

- File: `frontend/app/maintenance/page.tsx`
- Jadwal dan status tersimpan pada koleksi `maintenance_records`.
- Status: `planned`, `completed`, `cancelled`.

API: `GET/POST /api/maintenance`, `PATCH/DELETE /api/maintenance/{record_id}`

## 2.12 `/activity`

Log perubahan konfigurasi, insiden, zona, dan jadwal pemeliharaan.

- File: `frontend/app/activity/page.tsx`
- Riwayat disimpan pada koleksi MongoDB `activity_logs`.
- Endpoint baru memerlukan header `Authorization: Bearer <JWT>`.

API: `GET /api/activity?entity_type=<jenis>&limit=100`

---

# 3. Route Penanganan Sesi Frontend

## 3.1 Verifikasi sesi

Fungsi:

```text
frontend/lib/auth.ts
getToken()
setSession()
clearSession()
verifyTokenApi()
```

Pemanggilan verifikasi:

```http
GET /api/auth/me
Authorization: Bearer <JWT>
```

Kebijakan:

- Jika token valid, sesi diteruskan ke layout.
- Jika tidak ada/invalid, route non-login diarahkan ke `/login`.
- Jika backend tidak dapat dijangkau, frontend tidak menerima cache localStorage sebagai sesi yang valid.

---

# 4. Endpoint Backend FastAPI

## 4.1 `POST /api/auth/login`

Autentikasi pengguna dan pembuatan JWT.

Request:

```json
{
  "email": "operator@rondadigital.ai",
  "password": "password123"
}
```

Response sukses `200`:

```json
{
  "access_token": "<JWT>",
  "token_type": "bearer",
  "user": {
    "email": "operator@rondadigital.ai",
    "name": "Rizal Perdana",
    "role": "Operator K3"
  }
}
```

Response gagal `401`:

```json
{
  "detail": "Email atau kata sandi tidak valid. Periksa kembali kredensial Anda."
}
```

---

## 4.2 `GET /api/auth/me`

Memverifikasi JWT.

Header:

```http
Authorization: Bearer <JWT>
```

Response `200`:

```json
{
  "authenticated": true,
  "user": {
    "email": "operator@rondadigital.ai",
    "name": "Rizal Perdana",
    "role": "Operator K3"
  }
}
```

Response token tidak valid `401`:

```json
{
  "detail": "Token tidak valid atau telah kedaluwarsa"
}
```

---

## 4.3 `GET /api/stream`

Server-Sent Events untuk telemetri real-time.

Query optional:

```text
device_id=esp32-zone1
```

Contoh:

```http
GET /api/stream
GET /api/stream?device_id=esp32-zone1
Accept: text/event-stream
Authorization: Bearer <JWT>
```

Setiap klien menerima salinan event masing-masing; satu klien tidak mengonsumsi event dari klien lain.

Event telemetry:

```text
data: {"type":"telemetry","device_id":"esp32-zone1","temperature":31.4,"humidity":62.0,"gas_ppm":820,"status":"NORMAL","ts":"2026-11-23T03:33:44.298Z"}
```

Event alert:

```text
data: {"type":"alert","device_id":"esp32-zone1","status":"CRITICAL","gas_ppm":2800,"temperature":41.2,"humidity":55.0,"ts":"2026-11-23T03:33:44.298Z"}
```

Server mengirim keepalive setiap 15 detik.

---

## 4.4 `GET /api/telemetry`

Mengambil riwayat telemetri.

Query parameter:

| Parameter | Default | Maksimum | Fungsi |
|---|---:|---:|---|
| `device_id` | `esp32-zone1` | - | Filter perangkat |
| `from` | null | - | Waktu awal ISO8601 |
| `to` | null | - | Waktu akhir ISO8601 |
| `limit` | `500` | `5000` | Jumlah dokumen |

Contoh:

```http
GET /api/telemetry?device_id=esp32-zone1&limit=60
GET /api/telemetry?device_id=esp32-zone1&from=2026-11-23T03:00:00Z&to=2026-11-23T04:00:00Z&limit=200
```

Response:

```json
{
  "count": 2,
  "data": [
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
  ]
}
```

Data dikembalikan secara kronologis berdasarkan timestamp.

---

## 4.5 `GET /api/telemetry/daily-stats`

Menghasilkan statistik harian.

Parameter:

| Parameter | Default | Maksimum |
|---|---:|---:|
| `device_id` | `esp32-zone1` | - |
| `days` | `7` | `30` |

Contoh:

```http
GET /api/telemetry/daily-stats?device_id=esp32-zone1&days=7
```

Response:

```json
{
  "days": 7,
  "data": [
    {
      "date": "2026-11-23",
      "temp_min": 28.1,
      "temp_max": 37.4,
      "temp_avg": 31.8,
      "gas_min": 420,
      "gas_max": 2800,
      "gas_avg": 790,
      "humidity_avg": 61.5
    }
  ]
}
```

---

## 4.6 `GET /api/incidents`

Mengambil daftar incident.

Parameter:

| Parameter | Default | Maksimum |
|---|---:|---:|
| `resolved` | null | - |
| `limit` | `50` | `200` |

Nilai `resolved`:

- Tidak diberikan: semua incident.
- `false`: incident belum selesai.
- `true`: incident selesai.

Contoh:

```http
GET /api/incidents
GET /api/incidents?resolved=false&limit=50
GET /api/incidents?resolved=true
```

Response:

```json
{
  "count": 1,
  "data": [
    {
      "_id": "<MongoDB ObjectId>",
      "timestamp": "2026-11-23T03:33:44.298Z",
      "device_id": "esp32-zone1",
      "location": "Sekretariat HMTI",
      "severity": "CRITICAL",
      "peak_gas_ppm": 2800,
      "trigger_reason": "gas_critical+temperature_warning",
      "temperature": 41.2,
      "humidity": 55.0,
      "ai_action_plan": "<rencana tindakan dalam Markdown>",
      "resolved": false
    }
  ]
}
```

---

## 4.7 `PATCH /api/incidents/{incident_id}/resolve`

Menandai incident sebagai selesai.

Contoh:

```http
PATCH /api/incidents/691000000000000000000000/resolve
```

Response `200`:

```json
{
  "success": true,
  "incident_id": "691000000000000000000000"
}
```

Response tidak ditemukan `404`:

```json
{
  "detail": "Incident not found"
}
```

Endpoint juga menjadwalkan notifikasi WhatsApp penyelesaian melalui Fonnte sebagai background task.

---

## 4.8 `POST /api/config`

Mengirim konfigurasi ambang/perangkat ke ESP32 melalui MQTT.

Request dapat berisi sebagian atau seluruh field:

```json
{
  "gas_warning_ppm": 1500,
  "gas_critical_ppm": 2500,
  "temp_warning_c": 35.0,
  "temp_critical_c": 40.0,
  "update_interval_sec": 10
}
```

Field jaringan tidak dapat diubah lewat MQTT; Wi-Fi dan broker harus dikonfigurasi pada firmware.

Tabel field:

| Field | Tipe | Bawaan |
|---|---|---:|
| `gas_warning_ppm` | integer | `1500` |
| `gas_critical_ppm` | integer | `2500` |
| `temp_warning_c` | float | `35.0` |
| `temp_critical_c` | float | `40.0` |
| `update_interval_sec` | integer | `10` |

Response `200`:

```json
{
  "success": true,
  "topic": "rondadigital/zone1/config",
  "payload": {
    "gas_warning_ppm": 1500,
    "gas_critical_ppm": 2500,
    "temp_warning_c": 35.0,
    "temp_critical_c": 40.0,
    "update_interval_sec": 10
  },
  "delivery_status": "published"
}
```

Jika broker belum terhubung, perubahan tetap disimpan dan response mengembalikan `delivery_status: "pending"`. Backend menerbitkan konfigurasi retained saat koneksi broker pulih.

Response jika request kosong `400`:

```json
{
  "detail": "No config values provided"
}
```

Topik MQTT tujuan:

```text
rondadigital/zone1/config
```

---

## 4.9 `GET /api/config/current`

Mengambil konfigurasi aktif yang tersimpan pada MongoDB.

Response:

```json
{
  "gas_warning_ppm": 1500,
  "gas_critical_ppm": 2500,
  "temp_warning_c": 35.0,
  "temp_critical_c": 40.0,
  "update_interval_sec": 10
}
```

Password Wi-Fi dan kredensial broker tidak dikembalikan oleh endpoint ini. Nilai konfigurasi bertahan setelah backend restart.

---

## 4.10 `GET /api/ai/predictive`

Menghasilkan insight pemeliharaan prediktif dari telemetri 24 jam.

Parameter:

| Parameter | Default |
|---|---|
| `device_id` | `esp32-zone1` |

Contoh:

```http
GET /api/ai/predictive?device_id=esp32-zone1
```

Response:

```json
{
  "insight": "Teks rekomendasi prediktif dalam tiga kalimat.",
  "stats": {
    "date": "2026-11-23",
    "temp_min": 28.1,
    "temp_max": 37.4,
    "temp_avg": 31.8,
    "gas_min": 420,
    "gas_max": 2800,
    "gas_avg": 790,
    "humidity_avg": 61.5
  }
}
```

Jika data belum tersedia:

```json
{
  "insight": "Belum ada data sensor yang cukup untuk analisis prediktif."
}
```

---

## 4.11 `POST /api/ai/chat`

Chat Gemini dengan konteks 200 data telemetri terkini dalam 24 jam terakhir.

Request:

```json
{
  "message": "Bagaimana kondisi gas dan suhu saat ini?",
  "chat_history": [
    {
      "role": "user",
      "parts": [
        "Bagaimana tren suhu hari ini?"
      ]
    },
    {
      "role": "model",
      "parts": [
        "Suhu cenderung meningkat pada siang hari."
      ]
    }
  ]
}
```

Field `chat_history` bersifat opsional.

Response:

```json
{
  "response": "Pembacaan terbaru menunjukkan kondisi..."
}
```

---

## 4.12 `GET /api/reports`

Ringkasan telemetri harian dan insiden. Memerlukan JWT.

Parameter `device_id` dan `days` (1–90). Response memuat ringkasan, jumlah insiden, dan statistik harian.

## 4.13 Zona

Semua endpoint zona memerlukan JWT.

```http
GET    /api/zones
POST   /api/zones
PATCH  /api/zones/{zone_id}
DELETE /api/zones/{zone_id}
```

`POST` menerima `name`, `location`, `device_ids`, dan `active`. Data disimpan pada koleksi `zones`.

## 4.14 Pemeliharaan

Semua endpoint pemeliharaan memerlukan JWT.

```http
GET    /api/maintenance?status=planned
POST   /api/maintenance
PATCH  /api/maintenance/{record_id}
DELETE /api/maintenance/{record_id}
```

`POST` menerima `device_id`, `task`, `scheduled_at`, dan `notes`. Status yang didukung: `planned`, `completed`, `cancelled`.

## 4.15 `GET /api/activity`

Mengambil log aktivitas (JWT wajib). Filter opsional `entity_type`; jumlah maksimal 500.

Log otomatis dibuat untuk perubahan zona, pemeliharaan, konfigurasi, dan penyelesaian insiden.

## 4.16 `GET /health`

Readiness check backend dan dependensi MongoDB serta MQTT. Mengembalikan HTTP `200` jika semua layanan terhubung, atau `503` dengan `status: "degraded"` jika ada dependensi yang belum terhubung.

Contoh:

```http
GET /health
```

Response:

```json
{
  "status": "degraded",
  "service": "RondaDigital.ai Backend",
  "dependencies": {
    "mongodb": "up",
    "mqtt_listener": "down",
    "mqtt_publisher": "down"
  },
  "ts": "2026-11-23T03:33:44.298Z"
}
```

---

# 5. Struktur MQTT

## 5.1 Subscription backend

Backend memonitor wildcard:

```text
rondadigital/zone1/#  QoS 1
```

Hal ini mencakup:

- `rondadigital/zone1/telemetry`
- `rondadigital/zone1/alerts`
- `rondadigital/zone1/status`
- `rondadigital/zone1/config`

## 5.2 `rondadigital/zone1/telemetry`

Arah: ESP32 ke backend.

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

Diproses:

- Disimpan ke `telemetry_logs`.
- Diteruskan ke SSE queue sebagai event `telemetry`.

## 5.3 `rondadigital/zone1/alerts`

Arah: ESP32 ke backend.

```json
{
  "device_id": "esp32-zone1",
  "location": "Sekretariat HMTI",
  "temperature": 41.2,
  "humidity": 55.0,
  "gas_ppm": 2800,
  "status": "CRITICAL",
  "trigger_reason": "gas_critical+temperature_warning"
}
```

Diproses:

- Diteruskan ke SSE sebagai event `alert`.
- Jika `CRITICAL`, dibuat Gemini incident plan.
- Jika `CRITICAL`, dikirim ke WhatsApp melalui Fonnte.
- Rencana AI dan notifikasi menyebut data MQ-2 sebagai estimasi LPG, bukan kadar metana terkalibrasi.
- Disimpan ke `incident_logs`, termasuk `trigger_reason` dan puncak gas dari pembacaan sekitar insiden.

## 5.4 `rondadigital/zone1/status`

Pesan online:

```json
{
  "device_id": "esp32-zone1",
  "status": "online"
}
```

Pesan offline/LWT:

```json
{
  "device_id": "esp32-zone1",
  "status": "offline"
}
```

Status topic saat ini dicatat/log saja oleh backend dan belum disimpan sebagai health database.

## 5.5 `rondadigital/zone1/config`

Arah: backend ke ESP32.

Contoh:

```json
{
  "gas_warning_ppm": 1500,
  "gas_critical_ppm": 2500,
  "temp_warning_c": 35.0,
  "temp_critical_c": 40.0,
  "update_interval_sec": 10
}
```

ESP32 menerima callback MQTT, memproses JSON, lalu memperbarui nilai runtime.

---

# 6. Status dan Ambang

| Status | Kriteria |
|---|---|
| `NORMAL` | Gas `<1500 PPM` dan suhu `<35°C` |
| `WARNING` | Gas `>=1500 PPM` atau suhu `>=35°C` |
| `CRITICAL` | Gas `>=2500 PPM` atau suhu `>=40°C` |

Nilai dapat diubah melalui `/api/config`.

---

# 7. Format Data MongoDB

## `telemetry_logs`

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

## `incident_logs`

```json
{
  "timestamp": "2026-11-23T03:33:44.298Z",
  "device_id": "esp32-zone1",
  "location": "Sekretariat HMTI",
  "severity": "CRITICAL",
  "peak_gas_ppm": 2800,
  "temperature": 41.2,
  "humidity": 55.0,
  "ai_action_plan": "<markdown>",
  "resolved": false
}
```

---

# 8. Contoh Pengujian Cepat

Health backend:

```powershell
Invoke-RestMethod http://127.0.0.1:8000/health
```

Login:

```powershell
$body = @{
  email = "operator@rondadigital.ai"
  password = "password123"
} | ConvertTo-Json

Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8000/api/auth/login" `
  -ContentType "application/json" -Body $body
```

Ambil telemetri:

```powershell
Invoke-RestMethod "http://127.0.0.1:8000/api/telemetry?limit=10"
```

Ambil incident:

```powershell
Invoke-RestMethod "http://127.0.0.1:8000/api/incidents"
```

Tes MQTT:

```powershell
# Ganti alamat di bawah dengan IP LAN komputer yang menjalankan broker.
& "C:\Program Files\mosquitto\mosquitto_pub.exe" `
  -h 192.168.1.4 -p 1883 `
  -t "rondadigital/zone1/test" `
  -m "ready"
```
