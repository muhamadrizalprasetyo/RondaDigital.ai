"use client";

import { useEffect, useState } from "react";
import { Cpu, Sliders, Save, RotateCcw, Loader2, CheckCircle, Radio } from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

interface Config {
  gas_warning_ppm:  number;
  gas_critical_ppm: number;
  temp_warning_c:   number;
  temp_critical_c:  number;
}

export default function DevicesPage() {
  const [config, setConfig]     = useState<Config>({
    gas_warning_ppm: 1500, gas_critical_ppm: 2500,
    temp_warning_c: 35,    temp_critical_c: 40,
  });
  const [saving, setSaving]     = useState(false);
  const [saved, setSaved]       = useState(false);
  const [loading, setLoading]   = useState(true);

  useEffect(() => {
    fetch(`${API_URL}/api/config/current`)
      .then((r) => r.json())
      .then((d) => setConfig(d))
      .catch(() => {})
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

  const handleReset = () => {
    setConfig({ gas_warning_ppm: 1500, gas_critical_ppm: 2500, temp_warning_c: 35, temp_critical_c: 40 });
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
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Pengaturan Perangkat &amp; Ambang Batas</h1>
          <p className="text-xs font-semibold text-slate-500 mt-1 flex items-center gap-2">
            <Radio size={14} className="text-sky-600" />
            Pembaruan parameter batas sensor secara nirkabel (OTA) via MQTT ke ESP32-S3
          </p>
        </div>
      </div>

      {/* Device Card */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-sky-100 border border-sky-200 flex items-center justify-center text-sky-700 font-bold">
            <Cpu size={24} />
          </div>
          <div>
            <div className="font-extrabold text-slate-900 text-lg">esp32-zone1</div>
            <div className="text-xs font-semibold text-slate-500">Node ESP32-S3 · Kilang Utama (Zone 1) · Sensor DHT11 &amp; MQ-4</div>
          </div>
        </div>
        <div className="flex items-center gap-2 text-emerald-600 font-medium text-xs">
          <span className="relative flex items-center justify-center">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span className="absolute w-2 h-2 rounded-full bg-emerald-400 opacity-75 animate-ping" />
          </span>
          Koneksi MQTT Terhubung
        </div>
      </div>

      {/* Config Form */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs space-y-6">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2">
            <Sliders size={18} className="text-sky-600" />
            <h2 className="text-base font-extrabold text-slate-900">Parameter Ambang Batas Dinamis</h2>
          </div>
          <span className="text-xs font-mono font-bold text-sky-700 bg-sky-50 px-3 py-1 rounded-lg border border-sky-100">
            Topik MQTT: rondadigital/zone1/config
          </span>
        </div>

        {loading ? (
          <div className="flex items-center justify-center h-32">
            <Loader2 className="animate-spin text-sky-600" />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {fields.map(({ key, label, unit, min, max, step, color, desc }) => (
              <div key={key} className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700">{label}</span>
                  <span className="font-mono font-extrabold text-sm px-2.5 py-0.5 rounded-md bg-white border border-slate-200" style={{ color }}>
                    {config[key]} {unit}
                  </span>
                </div>
                <p className="text-xs text-slate-500 font-medium">{desc}</p>
                <div className="flex items-center gap-3 pt-1">
                  <input
                    type="range"
                    min={min} max={max} step={step}
                    value={config[key]}
                    onChange={(e) => setConfig({ ...config, [key]: parseFloat(e.target.value) })}
                    className="flex-1 h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-sky-600"
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex items-center gap-3 pt-4 border-t border-slate-100">
          <button className="btn-primary-blue" onClick={handleSave} disabled={saving}>
            {saving ? <Loader2 size={16} className="animate-spin" /> :
             saved  ? <CheckCircle size={16} /> :
                      <Save size={16} />}
            {saved ? "Konfigurasi Terkirim!" : "Kirim Konfigurasi via MQTT"}
          </button>
          <button className="btn-secondary-white" onClick={handleReset}>
            <RotateCcw size={15} /> Kembalikan Default
          </button>
          {saved && (
            <span className="text-xs font-bold text-emerald-600 animate-fade-in">
              ✓ Payload berhasil dikirim ke broker MQTT
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
