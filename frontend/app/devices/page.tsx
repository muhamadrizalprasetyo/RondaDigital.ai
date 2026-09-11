"use client";

import { useEffect, useState } from "react";
import { Cpu, Sliders, Save, RotateCcw, Loader2, CheckCircle, Radio, Wifi, Server, Key, Clock } from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

interface Config {
  gas_warning_ppm: number;
  gas_critical_ppm: number;
  temp_warning_c: number;
  temp_critical_c: number;
  wifi_ssid?: string;
  wifi_password?: string;
  mqtt_broker?: string;
  mqtt_port?: number;
  update_interval_sec?: number;
}

export default function DevicesPage() {
  const [config, setConfig] = useState<Config>({
    gas_warning_ppm: 1500,
    gas_critical_ppm: 2500,
    temp_warning_c: 35,
    temp_critical_c: 40,
    wifi_ssid: "Sekretariat_HMTI_WiFi",
    wifi_password: "••••••••••••",
    mqtt_broker: "192.168.1.100",
    mqtt_port: 1883,
    update_interval_sec: 2,
  });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`${API_URL}/api/config/current`)
      .then((r) => r.json())
      .then((d) => setConfig((prev) => ({ ...prev, ...d })))
      .catch(() => { })
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await fetch(`${API_URL}/api/config`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    const defaultConfig = {
      gas_warning_ppm: 1500,
      gas_critical_ppm: 2500,
      temp_warning_c: 35,
      temp_critical_c: 40,
      wifi_ssid: "Sekretariat_HMTI_WiFi",
      wifi_password: "",
      mqtt_broker: "192.168.1.6",
      mqtt_port: 1883,
      update_interval_sec: 2,
    };
    setConfig(defaultConfig);
    setSaving(true);
    try {
      await fetch(`${API_URL}/api/config`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(defaultConfig),
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } finally {
      setSaving(false);
    }
  };

  const fields = [
    {
      key: "gas_warning_ppm" as keyof Config,
      label: "Batas Waspada Gas Metana",
      unit: "PPM",
      min: 100, max: 9999, step: 50,
      color: "#D97706",
      desc: "Konsentrasi PPM metana yang memicu status Waspada",
    },
    {
      key: "gas_critical_ppm" as keyof Config,
      label: "Batas Kritis / Bahaya Metana",
      unit: "PPM",
      min: 500, max: 9999, step: 50,
      color: "#DC2626",
      desc: "Konsentrasi PPM metana yang memicu status Bahaya Kritis & Rencana Tindakan AI",
    },
    {
      key: "temp_warning_c" as keyof Config,
      label: "Batas Waspada Suhu Udara",
      unit: "°C",
      min: 20, max: 80, step: 0.5,
      color: "#D97706",
      desc: "Tingkat suhu udara yang memicu status Waspada",
    },
    {
      key: "temp_critical_c" as keyof Config,
      label: "Batas Kritis Suhu Udara",
      unit: "°C",
      min: 25, max: 80, step: 0.5,
      color: "#DC2626",
      desc: "Tingkat suhu udara yang memicu status Bahaya Kritis",
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header - Clean Unboxed Layout */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <h1 className="text-xl font-semibold text-slate-800 tracking-tight">Pengaturan Perangkat &amp; Ambang Batas</h1>
          <p className="text-xs text-slate-500 mt-0.5">Pembaruan parameter batas sensor dan koneksi WiFi/MQTT ke ESP32-S3</p>
        </div>
      </div>

      {/* Device Status */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-md bg-slate-100 flex items-center justify-center text-slate-700 border border-slate-200">
            <Cpu size={16} />
          </div>
          <div>
            <div className="font-mono text-sm font-semibold text-slate-800">esp32-zone1</div>
            <div className="text-xs text-slate-500">Node ESP32-S3 · Sekretariat HMTI</div>
          </div>
        </div>
        <div className="text-xs font-mono text-slate-600">
          <span className="inline-block w-1.5 h-1.5 bg-emerald-500 rounded-full align-middle mr-2" />
          MQTT Connected (192.168.1.100)
        </div>
      </div>

      {/* WiFi & Network Settings Card */}
      <div className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            <Wifi size={16} className="text-slate-600" />
            <h2 className="text-sm font-semibold text-slate-800">Pengaturan Jaringan WiFi &amp; Broker MQTT ESP32</h2>
          </div>
          <span className="text-[11px] font-mono text-slate-600">
            Interface: Station Mode (STA)
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="font-medium text-slate-700 block mb-1 flex items-center gap-1.5">
              <Wifi size={13} className="text-slate-400" /> SSID WiFi (Nama Access Point)
            </label>
            <input
              type="text"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-sky-100 outline-none font-mono text-xs"
              value={config.wifi_ssid || ""}
              onChange={(e) => setConfig({ ...config, wifi_ssid: e.target.value })}
              placeholder="Contoh: HSE_Industrial_Zone1"
            />
            <p className="text-[11px] text-slate-400 mt-1">Nama jaringan WiFi lokal tempat node ESP32-S3 terhubung.</p>
          </div>

          <div>
            <label className="font-medium text-slate-700 block mb-1 flex items-center gap-1.5">
              <Key size={13} className="text-slate-400" /> Kata Sandi WiFi (Password)
            </label>
            <input
              type="password"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-sky-100 outline-none font-mono text-xs"
              value={config.wifi_password || ""}
              onChange={(e) => setConfig({ ...config, wifi_password: e.target.value })}
              placeholder="Masukkan password WiFi baru..."
            />
            <p className="text-[11px] text-slate-400 mt-1">Sandi enkripsi WPA2/WPA3 jaringan.</p>
          </div>

          <div>
            <label className="font-medium text-slate-700 block mb-1 flex items-center gap-1.5">
              <Server size={13} className="text-slate-400" /> Alamat Broker MQTT (Host / IP)
            </label>
            <input
              type="text"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-sky-100 outline-none font-mono text-xs"
              value={config.mqtt_broker || ""}
              onChange={(e) => setConfig({ ...config, mqtt_broker: e.target.value })}
              placeholder="Contoh: 192.168.1.100 atau localhost"
            />
            <p className="text-[11px] text-slate-400 mt-1">IP lokal server Eclipse Mosquitto tempat publisher mengirimkan telemetri.</p>
          </div>

          <div>
            <label className="font-medium text-slate-700 block mb-1 flex items-center gap-1.5">
              <Clock size={13} className="text-slate-400" /> Interval Pengiriman Telemetri (Detik)
            </label>
            <input
              type="number"
              min={1} max={60}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-sky-100 outline-none font-mono text-xs"
              value={config.update_interval_sec || 2}
              onChange={(e) => setConfig({ ...config, update_interval_sec: parseInt(e.target.value) || 2 })}
            />
            <p className="text-[11px] text-slate-400 mt-1">Frekuensi pengolahan &amp; publikasi data sensor ke MQTT broker.</p>
          </div>
        </div>
      </div>

      {/* Sensor Threshold Config Form */}
      <div className="space-y-5">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            <Sliders size={15} className="text-slate-600" />
            <h2 className="text-sm font-semibold text-slate-800">Parameter Ambang Batas Sensor Dinamis</h2>
          </div>
          <span className="text-[11px] font-mono text-slate-600">
            Topik MQTT: rondadigital/zone1/config
          </span>
        </div>

        {loading ? (
          <div className="flex items-center justify-center h-32">
            <Loader2 className="animate-spin text-sky-600" size={20} />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {fields.map(({ key, label, unit, min, max, step, color, desc }) => (
              <div key={key} className="py-3 border-b border-slate-200 space-y-2">
                <div className="flex justify-between items-center gap-3">
                  <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-slate-600">{label}</span>
                  <span className="font-mono text-xs font-semibold text-slate-700" style={{ color }}>
                    {config[key] as number} {unit}
                  </span>
                </div>
                <p className="text-xs text-slate-500">{desc}</p>
                <div className="flex items-center gap-3 pt-1">
                  <input
                    type="range"
                    min={min} max={max} step={step}
                    value={config[key] as number}
                    onChange={(e) => setConfig({ ...config, [key]: parseFloat(e.target.value) })}
                    className="flex-1 h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-slate-700"
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex items-center gap-3 pt-3 border-t border-slate-100">
          <button className="flex items-center gap-2 bg-sky-600 hover:bg-sky-700 text-white font-bold py-2 px-4 rounded-lg transition-colors text-xs" onClick={handleSave} disabled={saving}>
            {saving ? <Loader2 size={15} className="animate-spin" /> :
              saved ? <CheckCircle size={15} /> :
                <Save size={15} />}
            {saved ? "Konfigurasi Terkirim!" : "Kirim Konfigurasi via MQTT (OTA)"}
          </button>
          <button className="flex items-center gap-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-semibold py-2 px-3.5 rounded-lg transition-colors text-xs" onClick={handleReset}>
            <RotateCcw size={14} /> Kembalikan Default
          </button>
          {saved && (
            <span className="text-xs font-bold font-mono text-emerald-600 animate-fade-in">
              ✓ Payload konfigurasi WiFi &amp; ambang batas dikirim ke broker MQTT
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
