# RondaDigital.ai — Frontend UI/UX Brief untuk Stitch

Dokumen ini menjadi brief desain untuk membuat atau merombak antarmuka RondaDigital.ai menggunakan Stitch. Fokus desain adalah aplikasi web monitoring K3/IIoT untuk operator lapangan dan administrator.

---

## 1. Tujuan Produk

RondaDigital.ai membantu operator memantau suhu, kelembapan, dan kadar gas secara real-time, mengenali kondisi berbahaya, meninjau insiden, mengatur threshold sensor, dan meminta insight AI berdasarkan data telemetri.

Pengguna utama:

- **Operator K3**: memantau kondisi zona, merespons peringatan, melihat panduan tindakan.
- **Admin**: mengelola konfigurasi perangkat dan pengaturan sistem.

Prioritas UI:

1. Keadaan bahaya harus terlihat segera dan tidak ambigu.
2. Nilai sensor dan unitnya mudah dibaca sekilas.
3. Status koneksi perangkat/broker dibedakan dari status keselamatan sensor.
4. Tindakan utama jelas: meninjau insiden, menutup insiden, menyimpan konfigurasi.
5. Tetap usable pada desktop, tablet, dan ponsel.

---

## 2. Arah Visual dan Design System

### Kepribadian visual

- Industrial safety monitoring, profesional dan tenang.
- Data-dense tetapi tetap rapi, tidak terasa seperti template admin generik.
- Gunakan warna netral untuk struktur dan warna status hanya untuk memberi makna.
- Hindari animasi dekoratif berlebihan; animasi hanya untuk status live/loading.

### Palet dasar yang sudah dipakai

| Peran | Warna |
|---|---|
| Background halaman | `#F5F7FB` |
| Surface/card | `#FFFFFF` |
| Border | `#E2E8F0` |
| Text utama | `#0F172A` |
| Text sekunder | `#475569` |
| Muted | `#64748B` |
| Primary/action | `#0EA5E9` atau navy `#0F172A` |
| Normal/aman | `#16A34A` |
| Warning/waspada | `#D97706` |
| Critical/bahaya | `#DC2626` |

Gunakan warna status bersama label teks dan ikon, jangan hanya mengandalkan warna.

### Tipografi

- UI: Plus Jakarta Sans, system sans fallback.
- Angka sensor, timestamp teknis, ID perangkat: JetBrains Mono.
- Headline halaman jelas dan ringkas; label metrik kecil tetapi tetap terbaca.
- Angka sensor menjadi fokus visual utama pada dashboard.

### Komponen visual

- Sidebar desktop lebar sekitar 224px; header sticky sekitar 72px.
- Card putih, border tipis, radius 10–16px, shadow lembut.
- Spacing konsisten berbasis kelipatan 4/8px.
- Ikon garis sederhana, setara Lucide.
- Grafik memiliki grid tipis, tooltip kontras, legend jelas, dan label satuan.

---

## 3. Navigasi dan Shell Aplikasi

### Sidebar

Item menu dan route:

| Label | Route |
|---|---|
| Dasbor Pemantauan | `/dashboard` |
| Analitik & Tren | `/analytics` |
| Log Insiden | `/alerts` |
| Kontrol Perangkat | `/devices` |
| Asisten AI | `/ai-assistant` |
| Pengaturan Sistem | `/settings` |

Sidebar memuat logo di atas, menu dengan state aktif yang jelas, dan footer status/identitas produk. Pada mobile, ubah menjadi drawer atau bottom navigation yang tidak menutupi konten.

### Header

Elemen yang diharapkan:

- Selector lokasi/perangkat, contoh `Zone 1 · esp32-zone1`.
- Indikator notifikasi bila ada alert aktif.
- Avatar, nama, role pengguna.
- Tombol logout.
- Opsional: indikator waktu pembaruan terakhir.

Selector lokasi harus tampak sebagai kontrol, bukan sekadar teks, tetapi jangan mengklaim multi-device aktif jika backend hanya menyediakan device default.

### Authentication behavior

- `/` mengarah ke `/dashboard`.
- Pengguna belum login diarahkan ke `/login`.
- Pengguna sudah login yang membuka `/login` diarahkan ke `/dashboard`.
- Jangan menampilkan sidebar pada halaman login.
- Sediakan state verifikasi sesi/loading.

---

## 4. Definisi Halaman

## 4.1 Login — `/login`

Tujuan: login cepat dan sederhana.

Elemen:

- Logo/wordmark RondaDigital.ai.
- Headline seperti “Masuk ke Dashboard K3”.
- Input email.
- Input password dengan toggle tampil/sembunyi.
- Tombol utama “Masuk”.
- Area error login yang jelas.
- Opsional di lingkungan demo: akses cepat Operator/Admin.
- Jangan menampilkan fitur register kecuali backend mendukungnya.

State:

- Default, password tersembunyi.
- Loading saat request login.
- Credential salah/API error.
- Validasi field kosong.

API: `POST /api/auth/login`.

---

## 4.2 Dashboard real-time — `/dashboard`

Tujuan: operator bisa memahami kondisi zona dalam beberapa detik.

### Hierarki konten yang disarankan

1. Page title: “Pemantauan Telemetri Real-Time”.
2. Bar status: status keselamatan sensor dan status koneksi SSE/perangkat.
3. Tiga kartu nilai terkini:
   - Suhu udara (°C)
   - Kelembapan (%)
   - Gas MQ-2 (estimasi LPG, bukan kadar metana terkalibrasi)
4. Area grafik histori singkat dan gauge kadar gas.
5. Threshold waspada/kritis yang sedang berlaku.
6. Tabel pembacaan terbaru.

### Data dan visualisasi

- Riwayat dashboard: maksimal 60 sampel.
- Suhu dan kelembapan sebagai garis.
- Gas PPM sebagai bar/seri tersendiri, dengan garis threshold warning dan critical.
- Gauge gas menunjukkan nilai terkini, unit PPM, batas warning/critical.
- Tabel menampilkan waktu WIB, suhu, kelembapan, gas, status.
- Nilai sensor kosong/awal harus ditampilkan sebagai “Menunggu data”, bukan angka nol yang menyesatkan.

### Status yang harus dibedakan

- Status keselamatan: `NORMAL`, `WARNING`, `CRITICAL`.
- Status streaming: `Terhubung` / `Terputus` / `Menyambung`.
- Status perangkat/MQTT jika tersedia dari backend.
- Jangan menyamakan SSE terhubung dengan sensor sehat.

### State penting

- Loading awal.
- Tidak ada telemetri.
- SSE terhubung dan menerima data.
- SSE putus dan reconnect.
- Warning atau critical.
- Timestamp data terakhir stale.
- Error API.

API:

- `GET /api/telemetry?limit=60`
- `GET /api/config/current`
- `GET /api/stream` (SSE)

---

## 4.3 Analitik & Tren — `/analytics`

Tujuan: mengidentifikasi pola dan mengevaluasi kondisi historis.

Konten:

- Page title dan deskripsi pendek.
- Device selector (default `esp32-zone1`).
- Pilihan rentang 7, 14, atau 30 hari.
- Tombol refresh.
- KPI cards:
  - Suhu maksimum.
  - Gas puncak.
  - Kelembapan rata-rata.
  - Level risiko.
- Grafik rentang suhu per hari.
- Grafik gas min/rata-rata/maks per hari.
- Tabel agregasi harian.
- Tombol export CSV.
- Panel rekomendasi operasional/AI.

State:

- Loading per grafik/insight.
- Data kosong untuk rentang pilihan.
- Error API/AI.
- Nilai risiko warning/critical harus mengikuti warna status sistem.

API:

- `GET /api/telemetry/daily-stats?device_id=esp32-zone1&days=7`
- `GET /api/ai/predictive?device_id=esp32-zone1`

---

## 4.4 Log Insiden — `/alerts`

Tujuan: triase dan dokumentasi peringatan.

Konten:

- Page title “Riwayat Peringatan dan Insiden K3”.
- Filter tabs: Semua, Masih aktif, Sudah selesai.
- Ringkasan: total kejadian, masih aktif, sudah ditutup.
- Tabel:
  - Waktu (WIB).
  - ID perangkat.
  - Gas MQ-2 (estimasi LPG; tampilkan catatan keterbatasan kalibrasi).
  - Suhu.
  - Level.
  - Status penyelesaian.
  - Aksi.
- Aksi “Lihat detail”.
- Aksi “Tutup insiden” untuk incident aktif.
- Modal/detail panel berisi metrik, AI action plan, dan grafik pembacaan sekitar waktu insiden.

Modal:

- Tutup via tombol X, klik backdrop, dan Escape.
- Tampilkan state action plan tidak tersedia.
- Setelah menutup insiden, refresh row dan tampilkan konfirmasi.

API:

- `GET /api/incidents`
- `GET /api/incidents?resolved=false`
- `GET /api/incidents?resolved=true`
- `GET /api/telemetry?device_id=...&from=...&to=...&limit=200`
- `PATCH /api/incidents/{incident_id}/resolve`

---

## 4.5 Kontrol Perangkat — `/devices`

Tujuan: mengatur nilai threshold dan parameter koneksi perangkat.

Konten:

- Identitas perangkat: `esp32-zone1`.
- Lokasi perangkat.
- Status koneksi perangkat/MQTT harus berasal dari data nyata jika tersedia; jika belum tersedia, beri label “Belum tersedia”, jangan hardcode “Connected”.
- Form Wi-Fi:
  - SSID.
  - Password sebagai input masked.
- Form broker:
  - Host/IP MQTT.
  - Port.
- Parameter interval pengiriman.
- Threshold:
  - Gas warning PPM.
  - Gas critical PPM.
  - Suhu warning °C.
  - Suhu critical °C.
- Tombol “Kirim konfigurasi via MQTT”.
- Tombol “Kembalikan default”.
- Status submit: menyimpan, sukses, gagal/tidak terkoneksi.
- Warning bahwa perubahan dikirim ke perangkat.

Interaksi:

- Input angka mempunyai batas min/max, validasi dan satuan terlihat.
- Warning threshold harus lebih kecil daripada critical threshold.
- Disable submit selama request.
- Tampilkan kesalahan jika publisher MQTT tidak tersambung.
- Password tidak pernah ditampilkan kembali jika tidak disediakan API.

API:

- `GET /api/config/current`
- `POST /api/config`

Catatan integrasi:

- Endpoint menerima `wifi_ssid`, `wifi_password`, `mqtt_broker`, `mqtt_port`, tetapi firmware harus benar-benar mengimplementasikan field itu agar perubahan bekerja. Jangan menjanjikan OTA Wi-Fi jika belum didukung firmware.
- Config backend saat ini in-memory dan reset ketika backend restart.

---

## 4.6 Asisten AI — `/ai-assistant`

Tujuan: operator bertanya tentang telemetri dan keselamatan.

Konten:

- Header “AI Safety Assistant”.
- Penjelasan bahwa jawaban memakai konteks telemetri 24 jam.
- Panel percakapan scrollable.
- Avatar/identitas operator dan asisten.
- Timestamp pesan.
- Markdown rendering untuk respons AI.
- Indikator “Menganalisis telemetri...”.
- Quick prompts:
  - “Apa tren sensor hari ini?”
  - “Apakah ada anomali pada estimasi gas MQ-2?”
  - “Berikan ringkasan kondisi Zone 1”
  - “Kapan insiden terakhir terjadi?”
- Input multiline.
- Enter untuk kirim; Shift+Enter untuk baris baru.
- Tombol kirim disabled ketika kosong/loading.
- Clear chat dengan konfirmasi bila perlu.

API:

- `POST /api/ai/chat`
- Request berisi `message` dan optional `chat_history`.

---

## 4.7 Pengaturan Sistem — `/settings`

Tujuan desain: informasi sistem, integrasi notifikasi, dan pengelolaan pengguna.

Tab UI saat ini:

- Informasi sistem.
- Notifikasi WhatsApp melalui Fonnte.
- Manajemen pengguna/RBAC.

Penting: halaman ini belum memiliki backend yang menyimpan Fonnte setting atau CRUD pengguna. Buat desain state sebagai prototype atau tandai kontrol belum aktif; jangan mengarang endpoint API.

---

## 5. Komponen UI yang Perlu Distitch

- App shell: sidebar, topbar, content container.
- Nav item: normal, hover, active, keyboard focus.
- User profile dropdown/area dan logout.
- Status chip: aman, waspada, bahaya.
- Connection indicator: connected, reconnecting, disconnected.
- Metric card dengan label, nilai besar, unit, icon, delta bila data tersedia.
- Gas gauge dengan threshold marker.
- Grafik time-series dan tooltip.
- Data table dengan empty/loading/error states.
- Filter tabs dan date-range control.
- Incident detail drawer/modal.
- Form field dengan helper text dan validation.
- Toast/inline feedback.
- AI chat bubble, quick prompt, typing indicator.
- Loading skeleton dan empty state.

---

## 6. Responsive Behavior

### Desktop (>= 1280px)

- Sidebar permanen.
- Header sticky.
- Dashboard KPI 3 kolom, grafik 2/3 lebar + gauge 1/3.
- Analytics menampilkan cards dan dua grafik berdampingan.
- Tabel dapat memakai lebar penuh.

### Tablet (768–1279px)

- Sidebar bisa collapse.
- KPI 2 kolom.
- Grafik menjadi satu atau dua kolom sesuai lebar.
- Tabel tetap scroll horizontal dengan kolom penting terlihat.

### Mobile (< 768px)

- Sidebar menjadi drawer/bottom nav.
- Header ringkas, lokasi/perangkat tidak memenuhi satu baris.
- KPI satu kolom atau grid 2 kolom untuk data singkat.
- Grafik tinggi cukup untuk dibaca, legend bisa scroll.
- Tabel scroll horizontal atau berubah menjadi cards.
- Modal menjadi full-screen sheet.
- Tombol aksi utama mudah disentuh (target minimal ~44px).

---

## 7. Aksesibilitas dan Safety UX

- Kontras teks normal minimal WCAG AA bila memungkinkan.
- Status selalu memakai teks, icon, dan warna.
- Alert critical punya ikon dan label jelas, tidak hanya animasi/pulse.
- Fokus keyboard terlihat di semua link, input, tombol, tab, modal.
- Form semua punya label eksplisit.
- Modal punya title, focus management, dan Escape close.
- Animasi pulse tidak boleh menjadi satu-satunya pemberi makna; hormati reduced motion.
- Angka selalu disertai satuan.
- Timestamp menandai zona waktu WIB.
- Jangan menampilkan password atau token sensitif sebagai teks.
- Jangan memakai red terus-menerus di area normal; merah dikhususkan untuk kondisi bahaya.

---

## 8. Batas Integrasi Teknis Frontend

Stack:

- Next.js 16 App Router.
- React 19.
- TypeScript.
- Tailwind CSS 4.
- Recharts untuk grafik.
- Lucide React untuk ikon.
- `react-markdown` untuk konten AI/action plan.

Pola komponen saat ini:

- Route page ada pada `frontend/app/<route>/page.tsx`.
- Shared shell: `components/LayoutWrapper.tsx`.
- Shared navigation: `components/Sidebar.tsx`.
- Shared header: `components/Header.tsx`.
- Auth helper: `lib/auth.ts`.
- API URL: `process.env.NEXT_PUBLIC_API_URL`.

Saat menerapkan hasil Stitch:

1. Pertahankan path route yang sudah ada.
2. Pertahankan struktur data dan endpoint pada catatan API proyek.
3. Pisahkan komponen presentasional dari fetching/state.
4. Jangan hardcode telemetry, status koneksi, incident counts, user list sebagai data produksi.
5. Gunakan loading, empty, stale, disconnected, error, success states.
6. Pertahankan SSE real-time untuk dashboard.
7. Jangan membuat backend route baru hanya untuk mendukung desain tanpa kesepakatan.
8. Gunakan locale Indonesia dan unit °C, %, PPM.
9. Tampilkan WIB untuk timestamp.
10. Jangan mengubah login/session behavior saat mendesain ulang visual.

---

## 9. Prompt Siap Tempel ke Stitch

```text
Design a polished, responsive web application UI for RondaDigital.ai, an Indonesian industrial safety / IIoT monitoring dashboard. The users are K3 safety operators and system administrators monitoring one ESP32 sensor node in Zone 1.

Visual direction:
- Professional industrial safety operations center; calm, precise, trustworthy.
- Light theme with #F5F7FB page background, white surfaces, #E2E8F0 borders, dark navy/slate text.
- Use sky blue as the primary action color. Use green only for NORMAL/AMAN, amber for WARNING/WASPADA, and red for CRITICAL/BAHAYA.
- Typography: Plus Jakarta Sans-like modern sans for interface; monospace for sensor readings, device IDs, and timestamps.
- Clean cards, subtle shadows, restrained rounded corners, clear data hierarchy, Lucide-like outline icons.
- Avoid decorative gradients, excessive glass effects, and unnecessary animation. Do not communicate safety state with color alone.

Create these routes/screens, preserving the exact paths:
1. /login — branded login form with email, masked password, show/hide password, loading and error states.
2. /dashboard — real-time K3 overview: connection state, current safety status, temperature °C, humidity %, methane PPM, 60-sample trend chart, gas gauge with warning/critical thresholds, latest readings table.
3. /analytics — 7/14/30-day selector, device selector, KPI cards, daily temperature and gas charts, aggregate table, CSV export, predictive insight panel.
4. /alerts — all/active/resolved filters, incident summary cards, incident table, incident detail modal with sensor readings and AI action plan, resolve action.
5. /devices — device identity and truthful connectivity state, Wi-Fi/MQTT settings, threshold inputs/sliders, save via MQTT and reset actions, validation and error/success feedback.
6. /ai-assistant — telemetry-aware chat, quick prompts, message history, markdown assistant responses, typing/loading state, clear chat.
7. /settings — system information, Fonnte WhatsApp settings, user/RBAC tabs; visually mark features as prototype/not connected where appropriate.

Application shell:
- Desktop: fixed/collapsible 224px left sidebar, sticky 72px top header with device/location selector, notification affordance, user profile and logout.
- Sidebar links: Dasbor Pemantauan, Analitik & Tren, Log Insiden, Kontrol Perangkat, Asisten AI, Pengaturan Sistem.
- Mobile: drawer or compact bottom navigation; cards stack; tables scroll or become compact cards; modal becomes full-screen sheet.

Safety UX requirements:
- Distinguish sensor safety status from network/SSE connection status.
- Show NORMAL, WARNING, CRITICAL labels with icons and colors.
- Include loading, no-data, stale-data, disconnected/reconnecting, error, and success states.
- Sensor values always show units and timestamps use Indonesian locale / WIB.
- Critical alert must be immediately noticeable but not rely on animation alone.
- Forms have explicit labels, helper text, validation, keyboard focus states, and touch targets around 44px.

Use realistic Indonesian labels. Keep the visual hierarchy optimized for an operator who needs to understand danger level within seconds. Do not invent extra routes, APIs, devices, or capabilities. Present component variants and responsive layouts for desktop, tablet, and mobile.
```

---

## 10. Checklist Saat Review Hasil Stitch

- [ ] Route dan label konsisten dengan daftar halaman.
- [ ] Dashboard menonjolkan status kritis dan nilai sensor terbaru.
- [ ] Status koneksi terpisah dari status sensor.
- [ ] Normal/warning/critical memiliki label teks yang jelas.
- [ ] Loading, empty, error, disconnected dan stale state tersedia.
- [ ] Angka menggunakan unit yang benar.
- [ ] Threshold warning dan critical terlihat jelas.
- [ ] Tabel usable di mobile.
- [ ] Modal incident mudah ditutup dan action resolve tidak ambigu.
- [ ] Konfigurasi password tidak terpampang.
- [ ] Pengaturan yang belum terhubung backend diberi tanda prototype.
- [ ] Desain tidak memerlukan endpoint atau fitur backend yang belum ada.
