// ============================================================
// config.h — Pin Definitions & Threshold Defaults
// RondaDigital.ai Edge Firmware v1.0
// MCU: ESP32 Wemos (LOLIN D32 / Wemos D1 Mini32)
// Sensor: MQ-2 (LPG, Asap, Propana) + DHT11
// ============================================================
#pragma once

// --- Pin Definitions (ESP32 Wemos) ---
// Wemos D1 Mini32 GPIO mapping:
//   D4  = GPIO2   → DHT11 DATA
//   D34 = GPIO34  → MQ-2 AOUT (ADC1_CH6, input-only, no pullup issue)
//   D5  = GPIO5   → TM1637 CLK  (opsional, hapus jika tidak pakai display)
//   D18 = GPIO18  → TM1637 DIO  (opsional)
#define PIN_DHT11           2       // GPIO2  (D4 pada Wemos) → DHT11 DATA
#define PIN_MQ2_ANALOG      39      // GPIO39 (VN, input-only) → MQ-2 AOUT
#define PIN_TM1637_CLK      5       // GPIO5  (D5 pada Wemos) → TM1637 CLK
#define PIN_TM1637_DIO      18      // GPIO18 (D18)           → TM1637 DIO

// --- Sensor Polling Intervals (ms) ---
#define DHT_POLL_MS         2000
#define MQ2_POLL_MS         1000
#define DISPLAY_SWITCH_MS   3000    // Alternate temp/gas on display
#define HEARTBEAT_MS        60000   // Force publish interval

// --- Publish Delta Thresholds ---
#define DELTA_TEMP_MIN      0.5f    // °C
#define DELTA_HUMIDITY_MIN  2.0f    // %
#define DELTA_GAS_MIN       50      // PPM

// --- Alert Thresholds (default, overridable via MQTT config topic) ---
#define GAS_WARNING_PPM     1500
#define GAS_CRITICAL_PPM    2500
#define TEMP_WARNING_C      35.0f
#define TEMP_CRITICAL_C     40.0f

// --- LittleFS Buffer ---
#define BUFFER_FILE_PATH    "/buffer.txt"
#define BUFFER_MAX_LINES    200     // Max lines before oldest are dropped

// --- MQTT Topics ---
#define TOPIC_TELEMETRY     "rondadigital/zone1/telemetry"
#define TOPIC_ALERTS        "rondadigital/zone1/alerts"
#define TOPIC_CONFIG        "rondadigital/zone1/config"
#define TOPIC_LWT           "rondadigital/zone1/status"

// --- MQ-2 Calibration ---
// Sensor MQ-2 mendeteksi: LPG, asap, propana, hidrogen, metana, alkohol, karbon monoksida
// Kalibrasi di udara bersih setelah warmup ~5 menit
// Kurva LPG (paling umum dipakai): PPM = A * (Rs/R0)^B
//   A = 987.99, B = -2.162  (dari datasheet MQ-2, kurva LPG)
// RL standar = 10kΩ, R0 ≈ 9.83kΩ di udara bersih (perlu kalibrasi aktual)
#define MQ2_RL_VALUE        10.0f   // kΩ — Load resistance
#define MQ2_R0_DEFAULT      9.83f   // kΩ — Ganti setelah kalibrasi di udara bersih
#define MQ2_ADC_RESOLUTION  4095.0f // ESP32 12-bit ADC
#define MQ2_VCC             3.3f    // ESP32 ADC reference voltage
