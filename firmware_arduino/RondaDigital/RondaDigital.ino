// ============================================================
//  RondaDigital.ai — Arduino IDE Sketch
//  Board  : ESP32 Wemos D1 R32
//  Sensors: MQ-2 (IO39) · DHT11 (IO14) · Buzzer (IO27)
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
//    Tools > Board > ESP32 Arduino > ESP32 Dev Module (Wemos D1 R32)
//    Tools > Upload Speed: 921600
//    Tools > Monitor Speed: 115200
// ============================================================

#include <WiFi.h>
#include <PubSubClient.h>
#include <DHT.h>
#include <ArduinoJson.h>
#include <LittleFS.h>
#include <math.h>
#include "secrets.h"

// ─────────────────────────────────────────────────────────────
//  KONFIGURASI — EDIT BAGIAN INI SESUAI KEBUTUHANMU
// ─────────────────────────────────────────────────────────────

// WiFi
const char* WIFI_SSID = RD_WIFI_SSID;
const char* WIFI_PASSWORD = RD_WIFI_PASSWORD;

// MQTT Broker (IP komputer yang jalankan backend RondaDigital)
const char* MQTT_BROKER = RD_MQTT_BROKER;
const int MQTT_PORT = RD_MQTT_PORT;
const char* MQTT_CLIENT   = "ronda-wemos-zone1";
const char* MQTT_USER = RD_MQTT_USERNAME;
const char* MQTT_PASS = RD_MQTT_PASSWORD;

// Device identity
const char* DEVICE_ID       = "esp32-zone1";
const char* DEVICE_LOCATION = "Sekretariat HMTI";

// ─────────────────────────────────────────────────────────────
//  PIN DEFINITIONS (Sesuai wiring kamu)
// ─────────────────────────────────────────────────────────────
#define PIN_DHT11      14   // IO14 → DHT11 DATA
#define PIN_MQ2_AO     39   // IO39 (VN, ADC1_CH3, input-only) → MQ-2 A0
#define PIN_LED_GREEN  25   // IO25 → LED hijau (NORMAL)
#define PIN_LED_RED    26   // IO26 → LED merah (CRITICAL)
#define PIN_BUZZER     27   // IO27 → Buzzer aktif (CRITICAL)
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
#define PUBLISH_INTERVAL  10000   // Default heartbeat; dapat diubah lewat MQTT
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
bool   dhtReady = false;

float  lastTemp     = -999.0f;
float  lastHumidity = -999.0f;
int    lastGasPpm   = -1;
String lastStatus   = "";

unsigned long tLastDht     = 0;
unsigned long tLastMq2     = 0;
unsigned long tLastPublish = 0;
unsigned long publishIntervalMs = PUBLISH_INTERVAL;

bool buzzerActive = false;
unsigned long tBuzzerOn = 0;
#define BUZZER_DURATION 3000UL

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
void bufferMessage(const String& payload, bool alert);
void triggerBuzzer();
void handleBuzzer();
void updateAlarmLeds();
void updateLedStatus();
void flushBuffer();

// ─────────────────────────────────────────────────────────────
//  OFFLINE BUFFER — Simpan & flush telemetri saat offline
//  File: /buffer.json berisi baris-baris JSON (1 per telemetri)
// ─────────────────────────────────────────────────────────────
#define BUFFER_PATH "/buffer.json"
#define ALERT_BUFFER_PATH "/alerts.json"
#define MAX_BUFFER_BYTES 8192  // Maks ~8KB agar tidak habiskan flash
#define BUFFER_FLUSH_INTERVAL 30000UL
unsigned long tLastBufferFlush = 0;

void bufferMessage(const String& payload, bool alert) {
  const char* path = alert ? ALERT_BUFFER_PATH : BUFFER_PATH;
  File f = LittleFS.open(path, FILE_APPEND);
  if (!f) {
    Serial.println("[FS] Gagal buka buffer untuk tulis");
    return;
  }
  // Cegah buffer membengkak
  if (f.size() + payload.length() + 1 > MAX_BUFFER_BYTES) {
    Serial.println("[FS] Buffer penuh, skip penyimpanan offline");
    f.close();
    return;
  }
  f.println(payload);
  f.close();
  Serial.println("[FS] Telemetri disimpan ke buffer offline");
}

void recoverBufferFile(const char* path) {
  String temporary = String(path) + ".tmp";
  String backup = String(path) + ".old";
  if (!LittleFS.exists(path) && LittleFS.exists(backup)) {
    LittleFS.rename(backup.c_str(), path);
  } else if (LittleFS.exists(path) && LittleFS.exists(backup)) {
    LittleFS.remove(backup.c_str());
  }
  if (LittleFS.exists(path) && LittleFS.exists(temporary)) {
    LittleFS.remove(temporary.c_str());
  }
}

void flushBufferFile(const char* path, const char* topic) {
  recoverBufferFile(path);
  if (!LittleFS.exists(path)) return;
  File source = LittleFS.open(path, FILE_READ);
  if (!source) return;

  String unsent;
  int sent = 0;
  bool allSent = true;
  while (source.available()) {
    String line = source.readStringUntil('\n');
    String original = line;
    line.trim();
    if (line.length() == 0) continue;
    if (!mqtt.connected() || !mqtt.publish(topic, line.c_str())) {
      unsent += original + "\n";
      while (source.available()) unsent += source.readStringUntil('\n') + "\n";
      allSent = false;
      break;
    }
    sent++;
    mqtt.loop();
    delay(50);
  }
  source.close();

  if (allSent) {
    LittleFS.remove(path);
  } else {
    String temporary = String(path) + ".tmp";
    String backup = String(path) + ".old";
    File remainder = LittleFS.open(temporary.c_str(), FILE_WRITE);
    if (!remainder) return;
    remainder.print(unsent);
    remainder.close();
    if (!LittleFS.rename(path, backup.c_str())) {
      LittleFS.remove(temporary.c_str());
      return;
    }
    if (LittleFS.rename(temporary.c_str(), path)) {
      LittleFS.remove(backup.c_str());
    } else {
      LittleFS.rename(backup.c_str(), path);
    }
  }
  Serial.printf("[FS] Flush %s: %d pesan terkirim\n", allSent ? "selesai" : "tertunda", sent);
}

void flushBuffer() {
  flushBufferFile(ALERT_BUFFER_PATH, TOPIC_ALERTS);
  flushBufferFile(BUFFER_PATH, TOPIC_TELEMETRY);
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

  pinMode(PIN_LED_GREEN, OUTPUT);
  pinMode(PIN_LED_RED, OUTPUT);
  digitalWrite(PIN_LED_GREEN, LOW);
  digitalWrite(PIN_LED_RED, LOW);

  pinMode(PIN_BUZZER, OUTPUT);
  digitalWrite(PIN_BUZZER, LOW);

  // ── LittleFS offline buffer init ────────────────────────
  if (!LittleFS.begin(true)) {
    Serial.println("[FS] LittleFS mount failed! Formatting...");
  } else {
    Serial.println("[FS] LittleFS mounted OK");
    recoverBufferFile(ALERT_BUFFER_PATH);
    recoverBufferFile(BUFFER_PATH);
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
      if (mqtt.connected()) flushBuffer();
    }
    mqtt.loop();
    if (mqtt.connected() && now - tLastBufferFlush >= BUFFER_FLUSH_INTERVAL) {
      tLastBufferFlush = now;
      flushBuffer();
    }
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
  bool heartbeat = (now - tLastPublish) >= publishIntervalMs;
  bool changed  = (newStatus != curStatus);

  curStatus = newStatus;

  if (tDelta || hDelta || gDelta || heartbeat) {
    const char* reason = heartbeat ? "heartbeat" : changed ? "status_change" : "delta";
    publishTelemetry(reason);
  }

  // ── Alert jika status naik ke WARNING/CRITICAL ───────────
  if (changed && (newStatus == "WARNING" || newStatus == "CRITICAL")) {
    publishAlert();
  }

  if (changed && newStatus == "CRITICAL") {
    triggerBuzzer();
  }
  handleBuzzer();
  updateAlarmLeds();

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
    int nextGasWarning = doc["gas_warning_ppm"] | gasWarningPpm;
    int nextGasCritical = doc["gas_critical_ppm"] | gasCriticalPpm;
    float nextTempWarning = doc["temp_warning_c"] | tempWarningC;
    float nextTempCritical = doc["temp_critical_c"] | tempCriticalC;
    unsigned long nextInterval = doc["update_interval_sec"] | (publishIntervalMs / 1000);
    if (nextGasWarning < 100 || nextGasCritical <= nextGasWarning ||
        nextGasCritical > 9999 || nextTempWarning <= 0 ||
        nextTempCritical <= nextTempWarning || nextTempCritical > 100 ||
        nextInterval < 1 || nextInterval > 3600) {
      Serial.println("[Config OTA] Konfigurasi ditolak: nilai di luar batas atau urutan threshold salah");
      return;
    }
    gasWarningPpm = nextGasWarning;
    gasCriticalPpm = nextGasCritical;
    tempWarningC = nextTempWarning;
    tempCriticalC = nextTempCritical;
    publishIntervalMs = nextInterval * 1000UL;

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
    dhtReady    = true;
    Serial.printf("[DHT11] Suhu: %.1f°C  Kelembapan: %.0f%%\n", curTemp, curHumidity);
  } else {
    dhtReady = false;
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
  // Sensor yang belum siap tidak boleh dilaporkan sebagai kondisi aman.
  if (!sensorReady || !dhtReady) {
    Serial.println("[Status] Sensor belum siap; status UNKNOWN.");
    return "UNKNOWN";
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

  if (mqtt.connected() && mqtt.publish(TOPIC_TELEMETRY, payload.c_str())) {
    Serial.printf("[MQTT] Telemetri terkirim (%s): %s\n", reason, payload.c_str());
  } else {
    bufferMessage(payload, false);
    Serial.println("[MQTT] Telemetri disimpan untuk pengiriman ulang.");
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
  String triggerReason;
  if (curGasPpm >= gasCriticalPpm) triggerReason += "gas_critical";
  else if (curGasPpm >= gasWarningPpm) triggerReason += "gas_warning";
  if (curTemp >= tempCriticalC) {
    if (triggerReason.length() > 0) triggerReason += "+";
    triggerReason += "temperature_critical";
  } else if (curTemp >= tempWarningC) {
    if (triggerReason.length() > 0) triggerReason += "+";
    triggerReason += "temperature_warning";
  }
  if (triggerReason.length() == 0) triggerReason = "threshold";

  doc["device_id"]  = DEVICE_ID;
  doc["location"]   = DEVICE_LOCATION;
  doc["status"]     = curStatus;
  doc["trigger_reason"] = triggerReason;
  doc["gas_ppm"]    = curGasPpm;
  doc["temperature"]= curTemp;
  doc["humidity"]   = curHumidity;
  doc["message"]    = String("Threshold terlampaui: ") + curStatus;

  String payload;
  serializeJson(doc, payload);

  if (mqtt.connected() && mqtt.publish(TOPIC_ALERTS, payload.c_str())) {
    Serial.printf("[MQTT] ALERT: %s\n", payload.c_str());
  } else {
    bufferMessage(payload, true);
    Serial.println("[MQTT] Alert disimpan untuk pengiriman ulang.");
  }
}

void updateAlarmLeds() {
  const bool normal = curStatus == "NORMAL";
  const bool critical = curStatus == "CRITICAL";
  digitalWrite(PIN_LED_GREEN, normal ? HIGH : LOW);
  digitalWrite(PIN_LED_RED, critical ? HIGH : LOW);
}

void triggerBuzzer() {
  digitalWrite(PIN_BUZZER, HIGH);
  buzzerActive = true;
  tBuzzerOn = millis();
  Serial.println("[Buzzer] Aktif selama 3 detik.");
}

void handleBuzzer() {
  if (buzzerActive && millis() - tBuzzerOn >= BUZZER_DURATION) {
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
