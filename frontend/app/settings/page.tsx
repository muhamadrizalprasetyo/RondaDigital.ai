"use client";

import { useEffect, useState } from "react";
import { Bell, RefreshCw, Shield, Users } from "lucide-react";
import { MotionSection } from "@/components/MotionPrimitives";

type SettingsTab = "general" | "notifications" | "users";

interface HealthResponse {
  status: string;
  dependencies?: {
    mongodb?: string;
    mqtt_listener?: string;
    mqtt_publisher?: string;
  };
  ts?: string;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<SettingsTab>("general");
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);

  const checkHealth = async () => {
    setHealthLoading(true);
    try {
      const res = await fetch(`${API_URL}/health`, { cache: "no-store" });
      const data = (await res.json()) as HealthResponse;
      setHealth(data);
    } catch {
      setHealth({ status: "unreachable" });
    } finally {
      setHealthLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetch(`${API_URL}/health`, { cache: "no-store" })
      .then((res) => res.json() as Promise<HealthResponse>)
      .then((data) => {
        if (active) setHealth(data);
      })
      .catch(() => {
        if (active) setHealth({ status: "unreachable" });
      });
    return () => {
      active = false;
    };
  }, []);

  const tabs = [
    { id: "general" as const, label: "Informasi Sistem", icon: Shield },
    { id: "notifications" as const, label: "Notifikasi WhatsApp", icon: Bell },
    { id: "users" as const, label: "Pengguna", icon: Users },
  ];

  const depBadge = (state?: string) => {
    if (state === "up") return "text-emerald-700";
    if (state === "down") return "text-rose-700";
    return "text-slate-600";
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-slate-100 p-1.5">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-all ${
              activeTab === id
                ? "border border-slate-200 bg-white text-sky-700 shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
            onClick={() => setActiveTab(id)}
            type="button"
          >
            <Icon size={14} /> {label}
          </button>
        ))}
      </div>

      {activeTab === "general" && (
        <MotionSection delay={0.04} className="space-y-4">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-slate-900">Status Layanan Backend (Live)</h2>
              <button
                type="button"
                onClick={() => void checkHealth()}
                disabled={healthLoading}
                className="btn-secondary-white px-3 py-1.5 text-xs"
              >
                <RefreshCw size={13} className={healthLoading ? "animate-spin" : ""} /> Periksa Ulang
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              {[
                { label: "MongoDB", state: health?.dependencies?.mongodb },
                { label: "MQTT Listener", state: health?.dependencies?.mqtt_listener },
                { label: "MQTT Publisher", state: health?.dependencies?.mqtt_publisher },
              ].map(({ label, state }) => (
                <div key={label} className="flex items-center justify-between gap-3 border-b border-slate-200 py-3">
                  <span className="text-xs font-semibold text-slate-700">{label}</span>
                  <span className={`font-semibold text-xs uppercase ${depBadge(state)}`}>
                    {state || (health?.status === "unreachable" ? "offline" : "...")}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
            <div className="divide-y divide-slate-100">
              {[
                { label: "Nama Platform", value: "RondaDigital.ai" },
                { label: "Backend", value: "FastAPI + Paho MQTT + MongoDB" },
                { label: "Broker", value: "Eclipse Mosquitto 2.0" },
                { label: "Board", value: "ESP32 Wemos D1 R32" },
                { label: "Sensor", value: "DHT11 + MQ-2 (estimasi LPG, belum terkalibrasi)" },
              ].map(({ label, value }) => (
                <div key={label} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <span className="text-sm font-semibold text-slate-600">{label}</span>
                  <span className="text-sm font-medium text-slate-700">
                    {value}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </MotionSection>
      )}

      {activeTab === "notifications" && (
        <MotionSection delay={0.04}>
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
            <h2 className="text-sm font-bold text-slate-900">WhatsApp via Fonnte</h2>
            <p className="mt-2 text-sm text-slate-600">
              Atur <code>FONNTE_TOKEN</code> dan <code>FONNTE_TARGET</code> di{" "}
              <code>backend/.env</code>, lalu mulai ulang backend.
            </p>
          </section>
        </MotionSection>
      )}

      {activeTab === "users" && (
        <MotionSection delay={0.04}>
          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
            <h2 className="text-sm font-bold text-amber-900">Manajemen akun belum tersedia</h2>
            <p className="mt-2 text-sm text-amber-800">
              Login saat ini memakai akun demonstrasi statis. Penambahan pengguna,
              penonaktifan akun, dan pembatasan akses berdasarkan peran belum didukung;
              jangan gunakan akun demo sebagai kontrol akses produksi.
            </p>
          </section>
        </MotionSection>
      )}
    </div>
  );
}
