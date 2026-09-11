// ============================================================
// main.cpp — RondaDigital.ai Edge Firmware v1.0
// MCU: ESP32 Wemos (LOLIN D32) | Sensors: DHT11, MQ-2 | Display: TM1637
// ============================================================
#include <Arduino.h>
#include <WiFi.h>
#include <PubSubClient.h>
#include <DHT.h>
#include <TM1637Display.h>
#include <ArduinoJson.h>
#include <LittleFS.h>
#include <math.h>

#include "secrets.h"
#include "config.h"

// ─── Object instances ────────────────────────────────────────
DHT dht(PIN_DHT11, DHT11);
TM1637Display display(PIN_TM1637_CLK, PIN_TM1637_DIO);
WiFiClient wifiClient;
PubSubClient mqtt(wifiClient);

// ─── Runtime state ───────────────────────────────────────────
float     currentTemp      = 0.0f;
float     currentHumidity  = 0.0f;
int       currentGasPpm    = 0;
String    currentStatus    = "NORMAL";

float     lastPublishedTemp      = -999.0f;
float     lastPublishedHumidity  = -999.0f;
int       lastPublishedGasPpm    = -1;
String    lastPublishedStatus    = "";

// Dynamic thresholds (overridable via MQTT config topic)
int       gasWarningPpm    = GAS_WARNING_PPM;
int       gasCriticalPpm   = GAS_CRITICAL_PPM;
float     tempWarningC     = TEMP_WARNING_C;
float     tempCriticalC    = TEMP_CRITICAL_C;

// Timers
unsigned long lastDhtRead       = 0;
unsigned long lastMq2Read       = 0;
unsigned long lastDisplaySwitch = 0;
unsigned long lastPublish       = 0;
bool          showingTemp       = true;
bool          wifiWasDown       = false;

// ─── Function prototypes ─────────────────────────────────────
void     connectWiFi();
void     connectMqtt();
void     mqttCallback(char* topic, byte* payload, unsigned int length);
void     readDHT11();
void     readMQ2();
void     updateDisplay();
String   computeStatus(float temp, float humidity, int gas);
bool     shouldPublish(String newStatus);
void     publishTelemetry(String reason);
void     publishAlert();
void     bufferToFile(String payload);
void     flushBuffer();
int      convertToMq2Ppm(int rawAdc);

// ============================================================
// SETUP
// ============================================================
void setup() {
    Serial.begin(115200);
    delay(500);
    Serial.println("\n[RondaDigital] Booting...");

    // Display init
    display.setBrightness(7);
    display.showNumberDec(8888);  // Lamp test
    delay(500);
    display.clear();

    // DHT init
    dht.begin();

    // LittleFS init
    if (!LittleFS.begin(true)) {
        Serial.println("[FS] LittleFS mount failed! Formatting...");
    } else {
        Serial.println("[FS] LittleFS mounted OK");
    }

    // Set ADC attenuation for MQ-2 (0-3.3V range)
    analogSetAttenuation(ADC_11db);

    // WiFi & MQTT
    connectWiFi();
    mqtt.setServer(MQTT_BROKER_IP, MQTT_BROKER_PORT);
    mqtt.setCallback(mqttCallback);
    mqtt.setBufferSize(1024);
    connectMqtt();

    // Flush any buffered data from previous offline session
    if (WiFi.status() == WL_CONNECTED && mqtt.connected()) {
        flushBuffer();
    }

    Serial.println("[RondaDigital] Boot complete.");
}

// ============================================================
// MAIN LOOP
// ============================================================
void loop() {
    unsigned long now = millis();

    // ── WiFi watchdog ──────────────────────────────────────
    if (WiFi.status() != WL_CONNECTED) {
        if (!wifiWasDown) {
            Serial.println("[WiFi] Disconnected — entering buffer mode");
            wifiWasDown = true;
        }
    } else {
        if (wifiWasDown) {
            Serial.println("[WiFi] Reconnected — flushing buffer");
            wifiWasDown = false;
            connectMqtt();
            flushBuffer();
        }
    }

    // ── MQTT keep-alive ───────────────────────────────────
    if (WiFi.status() == WL_CONNECTED) {
        if (!mqtt.connected()) {
            connectMqtt();
        }
        mqtt.loop();
    }

    // ── Sensor reads ──────────────────────────────────────
    if (now - lastDhtRead >= DHT_POLL_MS) {
        lastDhtRead = now;
        readDHT11();
    }
    if (now - lastMq2Read >= MQ2_POLL_MS) {
        lastMq2Read = now;
        readMQ2();
    }

    // ── Display multiplexing ──────────────────────────────
    if (now - lastDisplaySwitch >= DISPLAY_SWITCH_MS) {
        lastDisplaySwitch = now;
        updateDisplay();
        showingTemp = !showingTemp;
    }

    // ── Publish logic ─────────────────────────────────────
    String newStatus = computeStatus(currentTemp, currentHumidity, currentGasPpm);

    bool deltaTemp   = fabsf(currentTemp     - lastPublishedTemp)     >= DELTA_TEMP_MIN;
    bool deltaHum    = fabsf(currentHumidity - lastPublishedHumidity) >= DELTA_HUMIDITY_MIN;
    bool deltaGas    = abs(currentGasPpm     - lastPublishedGasPpm)   >= DELTA_GAS_MIN;
    bool statusChange = (newStatus != currentStatus);
    bool heartbeat   = (now - lastPublish) >= HEARTBEAT_MS;

    currentStatus = newStatus;

    if (deltaTemp || deltaHum || deltaGas || heartbeat) {
        String reason = heartbeat ? "heartbeat" :
                        statusChange ? "status_change" : "delta";
        publishTelemetry(reason);
    }

    if (statusChange && (newStatus == "WARNING" || newStatus == "CRITICAL")) {
        publishAlert();
    }
}

// ============================================================
// WiFi Connection
// ============================================================
void connectWiFi() {
    Serial.printf("[WiFi] Connecting to %s", WIFI_SSID);
    WiFi.mode(WIFI_STA);
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

    unsigned long start = millis();
    while (WiFi.status() != WL_CONNECTED && millis() - start < 15000) {
        delay(500);
        Serial.print(".");
    }
    if (WiFi.status() == WL_CONNECTED) {
        Serial.printf("\n[WiFi] Connected — IP: %s\n", WiFi.localIP().toString().c_str());
    } else {
        Serial.println("\n[WiFi] Failed — entering offline mode");
    }
}

// ============================================================
// MQTT Connection with LWT
// ============================================================
void connectMqtt() {
    int attempts = 0;
    while (!mqtt.connected() && attempts < 3) {
        Serial.printf("[MQTT] Connecting to %s:%d ...\n", MQTT_BROKER_IP, MQTT_BROKER_PORT);

        // Last Will Testament payload
        String lwt = "{\"device_id\":\"" DEVICE_ID "\",\"status\":\"offline\"}";

        bool ok = (strlen(MQTT_USERNAME) > 0)
            ? mqtt.connect(MQTT_CLIENT_ID, MQTT_USERNAME, MQTT_PASSWORD,
                           TOPIC_LWT, 1, true, lwt.c_str())
            : mqtt.connect(MQTT_CLIENT_ID, nullptr, nullptr,
                           TOPIC_LWT, 1, true, lwt.c_str());

        if (ok) {
            Serial.println("[MQTT] Connected!");
            mqtt.subscribe(TOPIC_CONFIG);
            // Publish online status
            String onlineMsg = "{\"device_id\":\"" DEVICE_ID "\",\"status\":\"online\"}";
            mqtt.publish(TOPIC_LWT, onlineMsg.c_str(), true);
        } else {
            Serial.printf("[MQTT] Failed (rc=%d) — retry in 3s\n", mqtt.state());
            delay(3000);
        }
        attempts++;
    }
}

// ============================================================
// MQTT Incoming Message Handler
// ============================================================
void mqttCallback(char* topic, byte* payload, unsigned int length) {
    String msg = "";
    for (unsigned int i = 0; i < length; i++) {
        msg += (char)payload[i];
    }
    Serial.printf("[MQTT] Received on %s: %s\n", topic, msg.c_str());

    if (String(topic) == TOPIC_CONFIG) {
        JsonDocument doc;
        DeserializationError err = deserializeJson(doc, msg);
        if (err) {
            Serial.println("[Config] JSON parse error");
            return;
        }
        if (doc["gas_warning_ppm"].is<int>())  gasWarningPpm  = doc["gas_warning_ppm"];
        if (doc["gas_critical_ppm"].is<int>()) gasCriticalPpm = doc["gas_critical_ppm"];
        if (doc["temp_warning_c"].is<float>()) tempWarningC   = doc["temp_warning_c"];
        if (doc["temp_critical_c"].is<float>()) tempCriticalC = doc["temp_critical_c"];
        Serial.printf("[Config] Updated — GasWarn:%d GasCrit:%d TempWarn:%.1f TempCrit:%.1f\n",
                      gasWarningPpm, gasCriticalPpm, tempWarningC, tempCriticalC);
    }
}

// ============================================================
// DHT11 Read
// ============================================================
void readDHT11() {
    float t = dht.readTemperature();
    float h = dht.readHumidity();
    if (!isnan(t) && !isnan(h)) {
        currentTemp     = t;
        currentHumidity = h;
    } else {
        Serial.println("[DHT11] Read failed");
    }
}

// ============================================================
// MQ-2 Read & PPM Conversion
// ============================================================
void readMQ2() {
    int raw = analogRead(PIN_MQ2_ANALOG);
    currentGasPpm = convertToMq2Ppm(raw);
}

int convertToMq2Ppm(int rawAdc) {
    if (rawAdc <= 0) return 0;
    // Rs = ((VCC / Vout) - 1) * RL
    float vout = ((float)rawAdc / MQ2_ADC_RESOLUTION) * MQ2_VCC;
    if (vout <= 0.001f) return 0;
    if (vout >= (MQ2_VCC - 0.01f)) vout = MQ2_VCC - 0.01f;

    float rs = ((MQ2_VCC / vout) - 1.0f) * MQ2_RL_VALUE;
    if (rs <= 0.001f) rs = 0.001f;

    float ratio = rs / MQ2_R0_DEFAULT;
    if (ratio <= 0.001f) ratio = 0.001f;

    // MQ-2 LPG characteristic curve (dari datasheet MQ-2):
    // PPM = 987.99 * (Rs/R0)^(-2.162)
    float ppm = 987.99f * powf(ratio, -2.162f);
    if (isnan(ppm) || isinf(ppm)) return 9999;
    return (int)constrain(ppm, 0, 9999);
}

// ============================================================
// TM1637 Display — Alternating Temp / Gas
// ============================================================
void updateDisplay() {
    if (showingTemp) {
        // Show temperature: e.g. "28.5" as 285 with decimal
        int tempInt = (int)(currentTemp * 10);
        display.showNumberDecEx(tempInt, 0b01000000, false, 4, 0); // dot after 3rd digit
    } else {
        // Show gas PPM
        display.showNumberDec(currentGasPpm, false);
    }
}

// ============================================================
// Status Computation
// ============================================================
String computeStatus(float temp, float humidity, int gas) {
    if (gas >= gasCriticalPpm || temp >= tempCriticalC) return "CRITICAL";
    if (gas >= gasWarningPpm  || temp >= tempWarningC)  return "WARNING";
    return "NORMAL";
}

// ============================================================
// Publish Decision Logic
// ============================================================
bool shouldPublish(String newStatus) {
    return (newStatus != lastPublishedStatus);
}

// ============================================================
// Build & Publish Telemetry Payload
// ============================================================
void publishTelemetry(String reason) {
    JsonDocument doc;
    doc["device_id"]     = DEVICE_ID;
    doc["location"]      = DEVICE_LOCATION;
    doc["temperature"]   = (float)((int)(currentTemp * 10)) / 10.0f;
    doc["humidity"]      = (float)((int)(currentHumidity * 10)) / 10.0f;
    doc["gas_ppm"]       = currentGasPpm;
    doc["status"]        = currentStatus;
    doc["trigger_reason"]= reason;
    doc["ts"]            = (unsigned long)(millis() / 1000); // Relative uptime; NTP can refine

    String payload;
    serializeJson(doc, payload);

    if (WiFi.status() == WL_CONNECTED && mqtt.connected()) {
        mqtt.publish(TOPIC_TELEMETRY, payload.c_str());
        Serial.printf("[MQTT] Published telemetry: %s\n", payload.c_str());
    } else {
        bufferToFile(payload);
        Serial.println("[Buffer] Payload queued to LittleFS");
    }

    lastPublishedTemp     = currentTemp;
    lastPublishedHumidity = currentHumidity;
    lastPublishedGasPpm   = currentGasPpm;
    lastPublishedStatus   = currentStatus;
    lastPublish           = millis();
}

// ============================================================
// Publish Alert Payload
// ============================================================
void publishAlert() {
    JsonDocument doc;
    doc["device_id"]  = DEVICE_ID;
    doc["location"]   = DEVICE_LOCATION;
    doc["status"]     = currentStatus;
    doc["gas_ppm"]    = currentGasPpm;
    doc["temperature"]= currentTemp;
    doc["humidity"]   = currentHumidity;
    doc["message"]    = String("Sensor threshold exceeded: ") + currentStatus;

    String payload;
    serializeJson(doc, payload);

    if (WiFi.status() == WL_CONNECTED && mqtt.connected()) {
        mqtt.publish(TOPIC_ALERTS, payload.c_str());
        Serial.printf("[MQTT] Alert published: %s\n", payload.c_str());
    } else {
        // Buffer alerts too
        bufferToFile(payload + "|ALERT");
    }
}

// ============================================================
// LittleFS Buffer Write
// ============================================================
void bufferToFile(String payload) {
    File f = LittleFS.open(BUFFER_FILE_PATH, "a");
    if (!f) {
        Serial.println("[FS] Cannot open buffer file for writing");
        return;
    }
    f.println(payload);
    f.close();
}

// ============================================================
// LittleFS Buffer Flush (on reconnect)
// ============================================================
void flushBuffer() {
    if (!LittleFS.exists(BUFFER_FILE_PATH)) return;

    File f = LittleFS.open(BUFFER_FILE_PATH, "r");
    if (!f) return;

    Serial.println("[Buffer] Flushing offline buffer...");
    int count = 0;
    while (f.available() && mqtt.connected()) {
        String line = f.readStringUntil('\n');
        line.trim();
        if (line.length() == 0) continue;

        if (line.endsWith("|ALERT")) {
            line.remove(line.length() - 6); // Strip |ALERT marker
            mqtt.publish(TOPIC_ALERTS, line.c_str());
        } else {
            mqtt.publish(TOPIC_TELEMETRY, line.c_str());
        }
        count++;
        delay(20); // Slight throttle to avoid flooding broker
    }
    f.close();
    LittleFS.remove(BUFFER_FILE_PATH);
    Serial.printf("[Buffer] Flushed %d messages\n", count);
}
