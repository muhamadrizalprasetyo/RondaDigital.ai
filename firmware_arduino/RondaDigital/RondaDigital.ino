// ============================================================
//  RondaDigital.ai — Arduino IDE Sketch
//  Board  : ESP32 Wemos D1 R32
//  Sensors: MQ-2 (IO36) · DHT11 (IO14) · Buzzer (IO27)
//  Target : MQTT Broker (backend RondaDigital)
// ============================================================
//
//  Library yang perlu diinstall via Arduino Library Manager:
//    1. PubSubClient          (by Nick O'Leary)   >= 2.8
//    2. DHT sensor library    (by Adafruit)       >= 1.4.6
//    3. Adafruit Unified Sensor (by Adafruit)     >= 1.1.14
//    4. ArduinoJson           (by Benoit Blanchon) >= 7.x
//
//  Board setup di Arduino IDE:
//    File > Preferences > Additional Board URLs:
//      https://dl.espressif.com/dl/package_esp32_index.json
//    Tools > Board > ESP32 Arduino > WEMOS D1 MINI ESP32
//    Tools > Upload Speed: 921600
//    Tools > Monitor Speed: 115200
// ============================================================

#include <WiFi.h>
#include <PubSubClient.h>
#include <DHT.h>
#include <ArduinoJson.h>
#include <LittleFS.h>
#include <math.h>

// ─────────────────────────────────────────────────────────────
//  KONFIGURASI — EDIT BAGIAN INI SESUAI KEBUTUHANMU
// ─────────────────────────────────────────────────────────────

// WiFi
const char* WIFI_SSID     = "Pak Muono WiFi";
const char* WIFI_PASSWORD = "rizalprasetyo";

// MQTT Broker (IP komputer yang jalankan backend RondaDigital)
const char* MQTT_BROKER   = "192.168.1.6";  // IP komputer yang jalankan Mosquitto
const int   MQTT_PORT     = 1883;
const char* MQTT_CLIENT   = "ronda-wemos-zone1";
const char* MQTT_USER     = "";               // Kosongkan jika tidak pakai auth
const char* MQTT_PASS     = "";

// Device identity
const char* DEVICE_ID       = "esp32-zone1";
const char* DEVICE_LOCATION = "Sekretariat HMTI";

// ─────────────────────────────────────────────────────────────
//  PIN DEFINITIONS (Sesuai wiring kamu)
// ─────────────────────────────────────────────────────────────
#define PIN_DHT11      14   // IO14 → DHT11 DATA
#define PIN_MQ2_AO     39   // IO39 (VN, ADC1_CH3, input-only) → MQ-2 A0
#define PIN_BUZZER     27   // IO27 → Buzzer (+)
#define PIN_LED_WIFI    2   // IO2  → Built-in LED (indikator WiFi/MQTT)
                            //  • Berkedip cepat  = sedang connecting
                            //  • Nyala terus     = WiFi + MQTT terhubung
                            //  • Mati            = terputus / gagal

// ─────────────────────────────────────────────────────────────
//  DYNAMIC THRESHOLD ALERT (Dapat diubah via MQTT Config OTA)
// ─────────────────────────────────────────────────────────────
int   gasWarningPpm   = 1500;  // Kuning / Waspada (default)
int   gasCriticalPpm  = 2500;  // Merah  / Bahaya (default)
float tempWarningC    = 35.0f; // Suhu waspada (default)
float tempCriticalC   = 40.0f; // Suhu bahaya (default)

// ─────────────────────────────────────────────────────────────
//  INTERVAL TIMING (ms)
// ─────────────────────────────────────────────────────────────
#define DHT_INTERVAL       2000   // Baca DHT tiap 2 detik
#define MQ2_INTERVAL       1000   // Baca MQ-2 tiap 1 detik
#define PUBLISH_INTERVAL  10000   // Kirim data tiap 10 detik (heartbeat)
#define DELTA_TEMP         0.5f   // Kirim jika suhu berubah >= 0.5°C
#define DELTA_HUMIDITY     2.0f   // Kirim jika kelembapan berubah >= 2%
#define DELTA_GAS          50     // Kirim jika gas berubah >= 50 PPM

// ─────────────────────────────────────────────────────────────
//  MQ-2 CALIBRATION
//  Kurva LPG (datasheet MQ-2): PPM = 987.99 × (Rs/R0)^(-2.162)
//  R0 diukur di udara bersih setelah warmup ~5 menit.
//  Jika pembacaan tidak akurat, ukur Rs saat udara bersih
//  dan set R0_DEFAULT ke nilai tersebut.
// ─────────────────────────────────────────────────────────────
#define MQ2_RL_KOHM     10.0f    // Load resistor = 10kΩ (biasanya sudah di modul)
#define MQ2_R0_DEFAULT   9.83f   // Ganti setelah kalibrasi!
#define MQ2_VCC          3.3f    // Tegangan referensi ADC ESP32
#define MQ2_ADC_MAX     4095.0f  // 12-bit ADC ESP32

// ─────────────────────────────────────────────────────────────
//  MQTT TOPICS
// ─────────────────────────────────────────────────────────────
#define TOPIC_TELEMETRY  "rondadigital/zone1/telemetry"
#define TOPIC_ALERTS     "rondadigital/zone1/alerts"
#define TOPIC_CONFIG     "rondadigital/zone1/config"
#define TOPIC_LWT        "rondadigital/zone1/status"

// ─────────────────────────────────────────────────────────────
//  OBJECTS
// ─────────────────────────────────────────────────────────────
DHT       dht(PIN_DHT11, DHT11);
WiFiClient   wifiClient;
PubSubClient mqtt(wifiClient);

// ─────────────────────────────────────────────────────────────
//  RUNTIME STATE
// ─────────────────────────────────────────────────────────────
float  curTemp     = 0.0f;
float  curHumidity = 0.0f;
int    curGasPpm   = 0;
String curStatus   = "NORMAL";
bool   sensorReady = false;   // false selama warmup MQ-2 (~30 detik pertama)

float  lastTemp     = -999.0f;
float  lastHumidity = -999.0f;
int    lastGasPpm   = -1;
String lastStatus   = "";

unsigned long tLastDht     = 0;
unsigned long tLastMq2     = 0;
unsigned long tLastPublish = 0;

bool buzzerActive  = false;
unsigned long tBuzzerOn = 0;
#define BUZZER_DURATION 3000  // Buzzer bunyi 3 detik tiap alert

// LED state (non-blocking blink)
unsigned long tLastLedToggle = 0;
bool          ledState        = false;
#define LED_BLINK_INTERVAL   250   // ms — kedip tiap 250ms saat connecting

// ─────────────────────────────────────────────────────────────
//  FORWARD DECLARATIONS
// ─────────────────────────────────────────────────────────────
void connectWiFi();
void connectMqtt();
void mqttCallback(char* topic, byte* payload, unsigned int len);
void readDHT11();
void readMQ2();
int  mq2ToPpm(int rawAdc);
String computeStatus();
void publishTelemetry(const char* reason);
void publishAlert();
void triggerBuzzer();
void handleBuzzer();
void updateLedStatus();
void flushBuffer();

// ─────────────────────────────────────────────────────────────
//  OFFLINE BUFFER — Simpan & flush telemetri saat offline
//  File: /buffer.json berisi baris-baris JSON (1 per telemetri)
// ─────────────────────────────────────────────────────────────
#define BUFFER_PATH "/buffer.json"
#define MAX_BUFFER_BYTES 8192  // Maks ~8KB agar tidak habiskan flash

void bufferTelemetry(const String& payload) {
  File f = LittleFS.open(BUFFER_PATH, FILE_APPEND);
  if (!f) {
    Serial.println("[FS] Gagal buka buffer untuk tulis");
    return;
  }
  // Cegah buffer membengkak
  if (f.size() + payload.length() > MAX_BUFFER_BYTES) {
    Serial.println("[FS] Buffer penuh, skip penyimpanan offline");
    f.close();
    return;
  }
  f.println(payload);  // 1 baris JSON per entry
  f.close();
  Serial.println("[FS] Telemetri disimpan ke buffer offline");
}

void flushBuffer() {
  if (!LittleFS.exists(BUFFER_PATH)) {
    Serial.println("[FS] Tidak ada data offline untuk dikirim");
    return;
  }
  File f = LittleFS.open(BUFFER_PATH, FILE_READ);
  if (!f) return;

  int sent = 0;
  while (f.available()) {
    String line = f.readStringUntil('\n');
    line.trim();
    if (line.length() == 0) continue;
    if (mqtt.publish(TOPIC_TELEMETRY, line.c_str())) {
      sent++;
    }
    mqtt.loop();  // Beri waktu PubSubClient memproses
    delay(50);
  }
  f.close();
  LittleFS.remove(BUFFER_PATH);  // Hapus setelah flush
  Serial.printf("[FS] Flush selesai: %d pesan offline terkirim\n", sent);
}

// ─────────────────────────────────────────────────────────────
//  SETUP
// ─────────────────────────────────────────────────────────────
void setup() {
  Serial.begin(115200);
  delay(300);
  Serial.println("\n[RondaDigital] Booting...");

  // LED indikator WiFi
  pinMode(PIN_LED_WIFI, OUTPUT);
  digitalWrite(PIN_LED_WIFI, LOW);

  // Buzzer
  pinMode(PIN_BUZZER, OUTPUT);
  digitalWrite(PIN_BUZZER, LOW);

  // Buzzer test singkat saat boot
  digitalWrite(PIN_BUZZER, HIGH);
  delay(150);
  digitalWrite(PIN_BUZZER, LOW);

  // ── LittleFS offline buffer init ────────────────────────
  if (!LittleFS.begin(true)) {
    Serial.println("[FS] LittleFS mount failed! Formatting...");
  } else {
    Serial.println("[FS] LittleFS mounted OK");
  }

  // ── FIX: Set ADC attenuation agar bisa baca hingga 3.3V ──
  // Tanpa ini, ADC ESP32 hanya baca max ~1.1V → MQ-2 selalu 4095 (saturasi)
  analogSetAttenuation(ADC_11db);
  Serial.println("[ADC] Atenuasi diset ke 11dB (0-3.3V range)");

  dht.begin();

  // LED berkedip selama proses connecting
  connectWiFi();

  mqtt.setServer(MQTT_BROKER, MQTT_PORT);
  mqtt.setCallback(mqttCallback);
  mqtt.setBufferSize(1024);
  connectMqtt();

  // Flush data offline jika terhubung
  if (WiFi.status() == WL_CONNECTED && mqtt.connected()) {
    flushBuffer();
  }

  // Update LED setelah boot selesai
  updateLedStatus();

  Serial.println("[RondaDigital] Boot selesai. Mulai monitoring...");
}

// ─────────────────────────────────────────────────────────────
//  LOOP
// ─────────────────────────────────────────────────────────────
void loop() {
  unsigned long now = millis();

  // ── WiFi watchdog (non-blocking) ──────────────────────────
  // Tidak pakai connectWiFi() langsung di sini agar tidak
  // memblokir loop 15 detik. Reconnect hanya dipicu sekali.
  static bool wifiWasDown = false;
  if (WiFi.status() != WL_CONNECTED) {
    if (!wifiWasDown) {
      Serial.println("[WiFi] Terputus — masuk mode offline");
      digitalWrite(PIN_LED_WIFI, LOW);
      wifiWasDown = true;
      // Coba reconnect di background (non-blocking via task)
      WiFi.disconnect(false);
      WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
    }
  } else {
    if (wifiWasDown) {
      Serial.printf("[WiFi] Terhubung kembali! IP: %s\n", WiFi.localIP().toString().c_str());
      digitalWrite(PIN_LED_WIFI, HIGH);
      wifiWasDown = false;
    }
  }

  // ── MQTT keep-alive (hanya jika WiFi OK) ─────────────────
  if (WiFi.status() == WL_CONNECTED) {
    if (!mqtt.connected()) {
      connectMqtt();
    }
    mqtt.loop();
  }

  // ── Baca sensor DHT11 ─────────────────────────────────────
  if (now - tLastDht >= DHT_INTERVAL) {
    tLastDht = now;
    readDHT11();
  }

  // ── Baca sensor MQ-2 ──────────────────────────────────────
  if (now - tLastMq2 >= MQ2_INTERVAL) {
    tLastMq2 = now;
    readMQ2();
  }

  // ── Hitung status & putuskan publikasi ────────────────────
  String newStatus = computeStatus();

  bool tDelta   = fabsf(curTemp     - lastTemp)     >= DELTA_TEMP;
  bool hDelta   = fabsf(curHumidity - lastHumidity) >= DELTA_HUMIDITY;
  bool gDelta   = abs(curGasPpm    - lastGasPpm)    >= DELTA_GAS;
  bool heartbeat = (now - tLastPublish) >= PUBLISH_INTERVAL;
  bool changed  = (newStatus != curStatus);

  curStatus = newStatus;

  if (tDelta || hDelta || gDelta || heartbeat) {
    const char* reason = heartbeat ? "heartbeat" : changed ? "status_change" : "delta";
    publishTelemetry(reason);
  }

  // ── Alert jika status naik ke WARNING/CRITICAL ───────────
  if (changed && (newStatus == "WARNING" || newStatus == "CRITICAL")) {
    publishAlert();
    triggerBuzzer();
  }

  // ── Matikan buzzer setelah durasi ─────────────────────────
  handleBuzzer();

  // ── Update LED status WiFi/MQTT ───────────────────────────
  updateLedStatus();
}

// ─────────────────────────────────────────────────────────────
//  WiFi Connect
// ─────────────────────────────────────────────────────────────
void connectWiFi() {
  Serial.printf("[WiFi] Menghubungkan ke %s", WIFI_SSID);

  // Reset WiFi state dulu agar tidak stuck
  WiFi.disconnect(true);
  delay(200);
  WiFi.mode(WIFI_STA);
  delay(100);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  unsigned long t = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - t < 15000) {
    // Kedip LED selama proses connecting
    digitalWrite(PIN_LED_WIFI, !digitalRead(PIN_LED_WIFI));
    delay(250);
    Serial.print(".");
  }
  if (WiFi.status() == WL_CONNECTED) {
    Serial.printf("\n[WiFi] Terhubung! IP: %s\n", WiFi.localIP().toString().c_str());
    digitalWrite(PIN_LED_WIFI, HIGH);  // LED nyala solid
  } else {
    Serial.println("\n[WiFi] Gagal terhubung.");
    digitalWrite(PIN_LED_WIFI, LOW);   // LED mati
  }
}

// ─────────────────────────────────────────────────────────────
//  MQTT Connect
// ─────────────────────────────────────────────────────────────
void connectMqtt() {
  int attempts = 0;
  while (!mqtt.connected() && attempts < 3) {
    Serial.printf("[MQTT] Menghubungkan ke %s:%d ...\n", MQTT_BROKER, MQTT_PORT);

    String lwt = "{\"device_id\":\"" + String(DEVICE_ID) + "\",\"status\":\"offline\"}";
    bool ok;

    if (strlen(MQTT_USER) > 0) {
      ok = mqtt.connect(MQTT_CLIENT, MQTT_USER, MQTT_PASS,
                        TOPIC_LWT, 1, true, lwt.c_str());
    } else {
      ok = mqtt.connect(MQTT_CLIENT, nullptr, nullptr,
                        TOPIC_LWT, 1, true, lwt.c_str());
    }

    if (ok) {
      Serial.println("[MQTT] Terhubung!");
      mqtt.subscribe(TOPIC_CONFIG);
      String onlineMsg = "{\"device_id\":\"" + String(DEVICE_ID) + "\",\"status\":\"online\"}";
      mqtt.publish(TOPIC_LWT, onlineMsg.c_str(), true);
    } else {
      Serial.printf("[MQTT] Gagal (rc=%d), coba lagi 3 detik...\n", mqtt.state());
      delay(3000);
    }
    attempts++;
  }
}

// ─────────────────────────────────────────────────────────────
//  MQTT Incoming (config override via OTA Web Dashboard)
// ─────────────────────────────────────────────────────────────
void mqttCallback(char* topic, byte* payload, unsigned int len) {
  String msg = "";
  for (unsigned int i = 0; i < len; i++) msg += (char)payload[i];
  Serial.printf("[MQTT] Pesan di %s: %s\n", topic, msg.c_str());

  if (String(topic) == TOPIC_CONFIG) {
    JsonDocument doc;
    DeserializationError err = deserializeJson(doc, msg);
    if (err) {
      Serial.println("[Config] JSON parse error!");
      return;
    }
    if (doc["gas_warning_ppm"].is<int>())   gasWarningPpm  = doc["gas_warning_ppm"];
    if (doc["gas_critical_ppm"].is<int>())  gasCriticalPpm = doc["gas_critical_ppm"];
    if (doc["temp_warning_c"].is<float>())  tempWarningC   = doc["temp_warning_c"];
    if (doc["temp_critical_c"].is<float>()) tempCriticalC = doc["temp_critical_c"];

    Serial.printf("[Config OTA] Ambang batas diperbarui! GasWarn: %d PPM | GasCrit: %d PPM | TempWarn: %.1f°C | TempCrit: %.1f°C\n",
                  gasWarningPpm, gasCriticalPpm, tempWarningC, tempCriticalC);
  }
}

// ─────────────────────────────────────────────────────────────
//  Baca DHT11
// ─────────────────────────────────────────────────────────────
void readDHT11() {
  float t = dht.readTemperature();
  float h = dht.readHumidity();
  if (!isnan(t) && !isnan(h)) {
    curTemp     = t;
    curHumidity = h;
    Serial.printf("[DHT11] Suhu: %.1f°C  Kelembapan: %.0f%%\n", curTemp, curHumidity);
  } else {
    Serial.println("[DHT11] Gagal baca, cek wiring IO14");
  }
}

// ─────────────────────────────────────────────────────────────
//  Baca MQ-2
// ─────────────────────────────────────────────────────────────
void readMQ2() {
  int raw = analogRead(PIN_MQ2_AO);
  Serial.printf("[MQ-2 Debug] Raw ADC IO39: %d\n", raw);

  // Jika raw ADC masih mendekati 4095 (saturasi), bisa karena kabel lepas atau baru menyala
  if (raw >= 4090) {
    Serial.println("[MQ-2]  Sensivitas tinggi / warmup... (Cek kabel AOUT di IO39)");
    if (!sensorReady) return;  // Selama warmup awal, skip status alert
  }

  curGasPpm    = mq2ToPpm(raw);
  sensorReady  = true;  // Pembacaan aktif
  Serial.printf("[MQ-2]  Raw ADC: %d  →  %d PPM\n", raw, curGasPpm);
}

int mq2ToPpm(int rawAdc) {
  if (rawAdc <= 10) return 0;

  // Konversi ADC → tegangan → Rs → rasio Rs/R0 → PPM
  float vout = ((float)rawAdc / MQ2_ADC_MAX) * MQ2_VCC;
  if (vout <= 0.001f) return 0;
  // Guard terhadap saturasi VCC (cegah vout == 3.3V yang membuat Rs == 0 & pow(0, -x) = inf)
  if (vout >= (MQ2_VCC - 0.01f)) vout = MQ2_VCC - 0.01f;

  float rs = ((MQ2_VCC / vout) - 1.0f) * MQ2_RL_KOHM;
  if (rs <= 0.001f) rs = 0.001f;

  float ratio = rs / MQ2_R0_DEFAULT;
  if (ratio <= 0.001f) ratio = 0.001f;

  // Kurva LPG MQ-2: PPM = 987.99 × (Rs/R0)^(-2.162)
  float ppm = 987.99f * powf(ratio, -2.162f);

  if (isnan(ppm) || isinf(ppm)) return 9999;
  return (int)constrain(ppm, 0, 9999);
}

// ─────────────────────────────────────────────────────────────
//  Hitung Status
// ─────────────────────────────────────────────────────────────
String computeStatus() {
  // Jika sensor MQ-2 belum ready (warmup / wiring error), paksa NORMAL
  // agar tidak ada false alarm
  if (!sensorReady) {
    Serial.println("[Status] MQ-2 belum siap, status dipaksa NORMAL selama warmup.");
    return "NORMAL";
  }
  if (curGasPpm >= gasCriticalPpm || curTemp >= tempCriticalC) return "CRITICAL";
  if (curGasPpm >= gasWarningPpm  || curTemp >= tempWarningC)  return "WARNING";
  return "NORMAL";
}

// ─────────────────────────────────────────────────────────────
//  Publish Telemetry
// ─────────────────────────────────────────────────────────────
void publishTelemetry(const char* reason) {
  JsonDocument doc;
  doc["device_id"]      = DEVICE_ID;
  doc["location"]       = DEVICE_LOCATION;
  doc["temperature"]    = (float)((int)(curTemp * 10)) / 10.0f;
  doc["humidity"]       = (float)((int)(curHumidity * 10)) / 10.0f;
  doc["gas_ppm"]        = curGasPpm;
  doc["status"]         = curStatus;
  doc["trigger_reason"] = reason;

  String payload;
  serializeJson(doc, payload);

  if (mqtt.publish(TOPIC_TELEMETRY, payload.c_str())) {
    Serial.printf("[MQTT] Telemetri terkirim (%s): %s\n", reason, payload.c_str());
  } else {
    Serial.println("[MQTT] Gagal kirim telemetri!");
  }

  lastTemp     = curTemp;
  lastHumidity = curHumidity;
  lastGasPpm   = curGasPpm;
  lastStatus   = curStatus;
  tLastPublish = millis();
}

// ─────────────────────────────────────────────────────────────
//  Publish Alert
// ─────────────────────────────────────────────────────────────
void publishAlert() {
  JsonDocument doc;
  doc["device_id"]  = DEVICE_ID;
  doc["location"]   = DEVICE_LOCATION;
  doc["status"]     = curStatus;
  doc["gas_ppm"]    = curGasPpm;
  doc["temperature"]= curTemp;
  doc["humidity"]   = curHumidity;
  doc["message"]    = String("Threshold terlampaui: ") + curStatus;

  String payload;
  serializeJson(doc, payload);

  mqtt.publish(TOPIC_ALERTS, payload.c_str());
  Serial.printf("[MQTT] ALERT: %s\n", payload.c_str());
}

// ─────────────────────────────────────────────────────────────
//  Buzzer
// ─────────────────────────────────────────────────────────────
void triggerBuzzer() {
  digitalWrite(PIN_BUZZER, HIGH);
  buzzerActive = true;
  tBuzzerOn    = millis();
  Serial.println("[Buzzer] AKTIF!");
}

void handleBuzzer() {
  if (buzzerActive && (millis() - tBuzzerOn >= BUZZER_DURATION)) {
    digitalWrite(PIN_BUZZER, LOW);
    buzzerActive = false;
    Serial.println("[Buzzer] Mati.");
  }
}

// ─────────────────────────────────────────────────────────────
//  LED Indikator WiFi + MQTT (non-blocking)
//  • WiFi + MQTT OK  → LED nyala solid
//  • WiFi OK, MQTT X → LED kedip lambat (500ms)
//  • WiFi X          → LED mati
// ─────────────────────────────────────────────────────────────
void updateLedStatus() {
  bool wifiOk = (WiFi.status() == WL_CONNECTED);
  bool mqttOk = mqtt.connected();

  if (!wifiOk) {
    // WiFi terputus → LED mati
    digitalWrite(PIN_LED_WIFI, LOW);
    ledState = false;
    return;
  }

  if (wifiOk && mqttOk) {
    // Semua OK → LED nyala solid
    digitalWrite(PIN_LED_WIFI, HIGH);
    ledState = true;
    return;
  }

  // WiFi OK tapi MQTT belum terhubung → kedip lambat 500ms
  if (millis() - tLastLedToggle >= 500) {
    tLastLedToggle = millis();
    ledState = !ledState;
    digitalWrite(PIN_LED_WIFI, ledState ? HIGH : LOW);
  }
}
