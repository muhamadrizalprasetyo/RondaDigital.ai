"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Save, RotateCcw, Loader2, CheckCircle, Clock } from "lucide-react";
import { MotionSection } from "@/components/MotionPrimitives";
import { apiFetch } from "@/lib/api";

interface Config {
  gas_warning_ppm: number;
  gas_critical_ppm: number;
  temp_warning_c: number;
  temp_critical_c: number;
  update_interval_sec: number;
}

export default function DevicesPage() {
  const [config, setConfig] = useState<Config>({
    gas_warning_ppm: 1500,
    gas_critical_ppm: 2500,
    temp_warning_c: 35,
    temp_critical_c: 40,
    update_interval_sec: 10,
  });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deliveryMessage, setDeliveryMessage] = useState("");

  useEffect(() => {
    apiFetch<Partial<Config>>("/api/config/current")
      .then((d) => setConfig((prev) => ({ ...prev, ...d })))
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const validateConfig = (cfg: Config): string | null => {
    if (cfg.gas_warning_ppm >= cfg.gas_critical_ppm) {
      return "Batas kritis gas harus lebih tinggi dari batas waspada.";
    }
    if (cfg.temp_warning_c >= cfg.temp_critical_c) {
      return "Batas kritis suhu harus lebih tinggi dari batas waspada.";
    }
    if (!Number.isFinite(cfg.update_interval_sec) || cfg.update_interval_sec < 1 || cfg.update_interval_sec > 3600) {
      return "Interval pengiriman telemetri harus antara 1 hingga 3600 detik.";
    }
    return null;
  };

  const handleSave = async () => {
    const validationError = validateConfig(config);
    if (validationError) {
      setError(validationError);
      return;
    }
    setSaving(true);
    try {
      const result = await apiFetch<{ delivery_status: string }>("/api/config", {
        method: "POST",
        body: JSON.stringify(config),
      });
      setDeliveryMessage(result.delivery_status === "published"
        ? "Konfigurasi tersimpan dan diterbitkan. Penerapan pada perangkat belum dikonfirmasi."
        : "Konfigurasi tersimpan; menunggu broker MQTT untuk pengiriman.");
      setError("");
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Konfigurasi gagal dikirim.");
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!window.confirm("Kembalikan seluruh ambang batas dan interval ke nilai default?")) return;
    const defaultConfig = {
      gas_warning_ppm: 1500,
      gas_critical_ppm: 2500,
      temp_warning_c: 35,
      temp_critical_c: 40,
      update_interval_sec: 10,
    };
    setConfig(defaultConfig);
    setSaving(true);
    try {
      const result = await apiFetch<{ delivery_status: string }>("/api/config", {
        method: "POST",
        body: JSON.stringify(defaultConfig),
      });
      setDeliveryMessage(result.delivery_status === "published"
        ? "Default tersimpan dan diterbitkan. Penerapan pada perangkat belum dikonfirmasi."
        : "Default tersimpan; menunggu broker MQTT untuk pengiriman.");
      setError("");
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Konfigurasi default gagal dikirim.");
    } finally {
      setSaving(false);
    }
  };

  const fields = [
    {
      key: "gas_warning_ppm" as keyof Config,
      label: "Batas Waspada Gas MQ-2 (estimasi LPG)",
      unit: "PPM",
      min: 100, max: 9999, step: 50,
      color: "#D97706",
    },
    {
      key: "gas_critical_ppm" as keyof Config,
      label: "Batas Kritis Gas MQ-2 (estimasi LPG)",
      unit: "PPM",
      min: 500, max: 9999, step: 50,
      color: "#DC2626",
    },
    {
      key: "temp_warning_c" as keyof Config,
      label: "Batas Waspada Suhu Udara",
      unit: "°C",
      min: 20, max: 80, step: 0.5,
      color: "#D97706",
    },
    {
      key: "temp_critical_c" as keyof Config,
      label: "Batas Kritis Suhu Udara",
      unit: "°C",
      min: 25, max: 80, step: 0.5,
      color: "#DC2626",
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-3">
          <Image
            src="/esp32-dev-board.jpg"
            alt="Foto board ESP32"
            width={48}
            height={48}
            className="h-12 w-12 shrink-0 object-cover object-top"
          />
          <div>
            <div className="text-sm font-semibold text-slate-800">esp32-zone1</div>
          </div>
        </div>
      </div>

      <MotionSection delay={0.04} className="panel p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="font-medium text-slate-700 block mb-1 flex items-center gap-1.5">
              <Clock size={13} className="text-slate-400" /> Interval Pengiriman Telemetri (Detik)
            </label>
            <input
              type="number"
              min={1} max={3600}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-sky-100 outline-none font-mono text-xs"
              value={config.update_interval_sec}
              onChange={(e) => {
                const val = e.target.value === "" ? 1 : Number(e.target.value);
                setConfig({ ...config, update_interval_sec: val });
              }}
            />
          </div>
          <div className="self-end space-y-2 border-l-2 border-amber-400 pl-3 py-1 text-amber-900">
            <p>Wi-Fi dan alamat broker disiapkan pada firmware lokal. Hanya ambang sensor dan interval yang dapat dikirim melalui MQTT.</p>
            <p>MQ-2 memakai estimasi LPG; nilai dan ambang ini bukan pengukuran metana terkalibrasi atau alat keselamatan tersertifikasi.</p>
          </div>
        </div>
      </MotionSection>

      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>}

      <MotionSection delay={0.1} className="panel p-5 space-y-5">
        {loading ? (
          <div className="flex items-center justify-center h-32">
            <Loader2 className="animate-spin text-sky-600" size={20} />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {fields.map(({ key, label, unit, min, max, step, color }) => (
              <div key={key} className="py-3 border-b border-slate-200 space-y-2">
                <div className="flex justify-between items-center gap-3">
                  <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-slate-600">{label}</span>
                  <span className="font-mono text-xs font-semibold text-slate-700" style={{ color }}>
                    {config[key] as number} {unit}
                  </span>
                </div>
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
          <button className="flex items-center gap-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-semibold py-2 px-3.5 rounded-lg transition-colors text-xs disabled:opacity-60" onClick={handleReset} disabled={saving}>
            <RotateCcw size={14} /> Kembalikan Default
          </button>
          {saved && deliveryMessage && (
            <span className="text-xs font-semibold text-emerald-700 animate-fade-in">
              {deliveryMessage}
            </span>
          )}
        </div>
      </MotionSection>
    </div>
  );
}
