// ============================================================
// config.h — Pin Definitions & Threshold Defaults
// RondaDigital.ai Edge Firmware v1.0
// ============================================================
#pragma once

// --- Pin Definitions ---
#define PIN_DHT11           4       // GPIO4 → DHT11 DATA pin
#define PIN_MQ4_ANALOG      1       // GPIO1 → MQ-4 AOUT (ADC1_CH0)
#define PIN_TM1637_CLK      5       // GPIO5 → TM1637 CLK
#define PIN_TM1637_DIO      6       // GPIO6 → TM1637 DIO

// --- Sensor Polling Intervals (ms) ---
#define DHT_POLL_MS         2000
#define MQ4_POLL_MS         1000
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

// --- MQ-4 Calibration ---
// R0 = sensor resistance in clean air (calibrate once at startup after warmup)
// Using standard load resistance RL = 10kΩ
#define MQ4_RL_VALUE        10.0f   // kΩ
#define MQ4_R0_DEFAULT      9.83f   // kΩ — adjust after calibration
#define MQ4_ADC_RESOLUTION  4095.0f // ESP32 12-bit ADC
#define MQ4_VCC             3.3f    // ESP32 ADC reference voltage
