"use client";

import { useState } from "react";
import { Shield, Bell, Users, Save, Loader2, CheckCircle, Key } from "lucide-react";

export default function SettingsPage() {
  const [telegramChatId, setTelegramChatId] = useState("");
  const [saving, setSaving]                 = useState(false);
  const [saved, setSaved]                   = useState(false);
  const [activeTab, setActiveTab]           = useState<"general" | "notifications" | "users">("general");

  const handleSave = async () => {
    setSaving(true);
    await new Promise((r) => setTimeout(r, 800));
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  const tabs = [
    { id: "general" as const,       label: "Informasi Sistem", icon: Shield },
    { id: "notifications" as const, label: "Notifikasi Telegram", icon: Bell },
    { id: "users" as const,         label: "Manajemen Pengguna (RBAC)", icon: Users },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Pengaturan Sistem &amp; Pengguna</h1>
          <p className="text-xs font-semibold text-slate-500 mt-1">
            Status infrastruktur lokal, integrasi notifikasi Telegram, dan hak akses pengguna (RBAC)
          </p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex gap-2 bg-slate-100 p-1.5 rounded-xl border border-slate-200 w-fit">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
              activeTab === id
                ? "bg-white text-sky-700 shadow-2xs border border-slate-200"
                : "text-slate-600 hover:text-slate-900"
            }`}
            onClick={() => setActiveTab(id)}
          >
            <Icon size={14} /> {label}
          </button>
        ))}
      </div>

      {/* General Tab */}
      {activeTab === "general" && (
        <div className="space-y-5">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs">
            <h2 className="text-base font-extrabold text-slate-900 mb-4 pb-2 border-b border-slate-100">
              Ringkasan Lingkungan Operasional
            </h2>
            <div className="divide-y divide-slate-100">
              {[
                { label: "Nama Platform",     value: "RondaDigital.ai v1.0.0" },
                { label: "Layanan Backend",   value: "FastAPI + Paho MQTT + Motor Async" },
                { label: "Basis Data",        value: "MongoDB (Lokal) — Time-Series Collection" },
                { label: "Broker MQTT",       value: "Eclipse Mosquitto 2.0 (localhost:1883)" },
                { label: "Engine AI Keselamatan", value: "Gemini 2.0 Flash" },
                { label: "Hardware Node",     value: "ESP32-S3 (PlatformIO + ArduinoJson)" },
              ].map(({ label, value }) => (
                <div key={label} className="flex justify-between items-center py-3">
                  <span className="text-sm font-semibold text-slate-600">{label}</span>
                  <span className="font-mono text-xs font-bold text-sky-700 bg-sky-50 px-2.5 py-1 rounded-md border border-sky-100">
                    {value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Notifications Tab */}
      {activeTab === "notifications" && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs space-y-5">
          <h2 className="text-base font-extrabold text-slate-900 pb-2 border-b border-slate-100">
            Pengaturan Bot Peringatan Darurat Telegram
          </h2>
          <div className="space-y-4 max-w-xl">
            <div>
              <label className="text-xs font-bold uppercase tracking-wider text-slate-700 block mb-1.5">
                Token Bot Telegram
              </label>
              <div className="relative">
                <Key size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  className="custom-input pl-9"
                  placeholder="1234567890:AAF..."
                />
              </div>
              <p className="text-xs text-slate-400 mt-1">Tersimpan secara aman di berkas <code className="font-mono text-sky-600">backend/.env</code>.</p>
            </div>
            <div>
              <label className="text-xs font-bold uppercase tracking-wider text-slate-700 block mb-1.5">
                ID Chat Telegram
              </label>
              <input
                className="custom-input font-mono"
                placeholder="-100123456789"
                value={telegramChatId}
                onChange={(e) => setTelegramChatId(e.target.value)}
              />
            </div>

            <button className="btn-primary-blue" onClick={handleSave} disabled={saving}>
              {saving ? <Loader2 size={15} className="animate-spin" /> :
               saved  ? <CheckCircle size={15} /> : <Save size={15} />}
              {saved ? "Pengaturan Tersimpan!" : "Simpan Pengaturan Notifikasi"}
            </button>
          </div>
        </div>
      )}

      {/* Users Tab */}
      {activeTab === "users" && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-extrabold text-slate-900">Manajemen Pengguna (RBAC)</h2>
            <button className="btn-primary-blue text-xs py-1.5 px-3">+ Tambah Pengguna Baru</button>
          </div>
          <table className="custom-table">
            <thead>
              <tr>
                <th>Email</th>
                <th>Nama Lengkap</th>
                <th>Peran (Role)</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {[
                { email: "admin@rondadigital.ai", name: "Administrator", role: "Admin",    active: true },
                { email: "operator@rondadigital.ai", name: "Rizal Perdana", role: "Operator Utama", active: true },
                { email: "viewer@rondadigital.ai",   name: "Pengawas Lapangan", role: "Pengawas", active: false },
              ].map((u) => (
                <tr key={u.email}>
                  <td className="font-mono text-xs font-semibold">{u.email}</td>
                  <td className="font-bold text-slate-900">{u.name}</td>
                  <td>
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-mono font-medium bg-slate-100 text-slate-700 border border-slate-200">{u.role}</span>
                  </td>
                  <td>
                    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${u.active ? "text-emerald-600" : "text-slate-400"}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${u.active ? "bg-emerald-500" : "bg-slate-400"}`} />
                      {u.active ? "Aktif" : "Nonaktif"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
