"use client";

import { useEffect, useState } from "react";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer,
} from "recharts";
import { Calendar, TrendingUp, RefreshCw, Loader2, BarChart3, Sparkles } from "lucide-react";
import ReactMarkdown from "react-markdown";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

interface DailyStat {
  date: string;
  temp_min: number; temp_max: number; temp_avg: number;
  gas_min: number;  gas_max: number;  gas_avg: number;
  humidity_avg: number;
}

export default function AnalyticsPage() {
  const [stats, setStats]                 = useState<DailyStat[]>([]);
  const [days, setDays]                   = useState(7);
  const [loading, setLoading]             = useState(false);
  const [insight, setInsight]             = useState<string>("");
  const [insightLoading, setInsightLoading] = useState(false);

  const fetchStats = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/telemetry/daily-stats?days=${days}`);
      const data = await res.json();
      setStats(data.data || []);
    } finally {
      setLoading(false);
    }
  };

  const fetchInsight = async () => {
    setInsightLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/ai/predictive`);
      const data = await res.json();
      setInsight(data.insight || "");
    } finally {
      setInsightLoading(false);
    }
  };

  useEffect(() => { fetchStats(); }, [days]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Analitik &amp; Riwayat Tren Telemetri</h1>
          <p className="text-xs font-semibold text-slate-500 mt-1 flex items-center gap-2">
            <BarChart3 size={14} className="text-sky-600" />
            Agregasi statistik harian &amp; analisis pemeliharaan prediktif (K3)
          </p>
        </div>

        {/* Date Filter Pills */}
        <div className="flex items-center gap-2 bg-slate-100 p-1.5 rounded-xl border border-slate-200">
          <Calendar size={15} className="text-slate-500 ml-1" />
          {[7, 14, 30].map((d) => (
            <button
              key={d}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                days === d
                  ? "bg-white text-sky-700 shadow-2xs border border-slate-200"
                  : "text-slate-600 hover:text-slate-900"
              }`}
              onClick={() => setDays(d)}
            >
              {d} Hari
            </button>
          ))}
          <button
            className="p-1 text-slate-500 hover:text-slate-800 transition-colors"
            onClick={fetchStats}
            title="Perbarui Data"
          >
            <RefreshCw size={14} />
          </button>
        </div>
      </div>

      {/* Area Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Temp Chart */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs">
          <h2 className="text-base font-extrabold text-slate-900 mb-4 pb-2 border-b border-slate-100">
            Rentang Suhu Harian (°C)
          </h2>
          {loading ? (
            <div className="flex items-center justify-center h-48">
              <Loader2 className="animate-spin text-sky-600" />
            </div>
          ) : (
            <div className="w-full h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={stats}>
                  <defs>
                    <linearGradient id="tempGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#F43F5E" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#F43F5E" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#64748B" }} stroke="#CBD5E1" />
                  <YAxis domain={[15, 55]} tick={{ fontSize: 11, fill: "#64748B" }} stroke="#CBD5E1" />
                  <Tooltip contentStyle={{ background: "#FFFFFF", borderRadius: 12, border: "1px solid #E2E8F0", boxShadow: "0 4px 12px rgba(0,0,0,0.05)" }} />
                  <Area type="monotone" dataKey="temp_max" name="Suhu Maks" stroke="#F43F5E" fill="url(#tempGrad)" strokeWidth={2.5} />
                  <Area type="monotone" dataKey="temp_avg" name="Suhu Rata-rata" stroke="#F59E0B" fill="none" strokeWidth={2} strokeDasharray="3 3" />
                  <Area type="monotone" dataKey="temp_min" name="Suhu Min" stroke="#0284C7" fill="none" strokeWidth={1.5} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Gas Chart */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs">
          <h2 className="text-base font-extrabold text-slate-900 mb-4 pb-2 border-b border-slate-100">
            Kadar Gas Metana Harian (PPM)
          </h2>
          {loading ? (
            <div className="flex items-center justify-center h-48">
              <Loader2 className="animate-spin text-sky-600" />
            </div>
          ) : (
            <div className="w-full h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={stats}>
                  <defs>
                    <linearGradient id="gasGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0284C7" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#0284C7" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#64748B" }} stroke="#CBD5E1" />
                  <YAxis tick={{ fontSize: 11, fill: "#64748B" }} stroke="#CBD5E1" />
                  <Tooltip contentStyle={{ background: "#FFFFFF", borderRadius: 12, border: "1px solid #E2E8F0", boxShadow: "0 4px 12px rgba(0,0,0,0.05)" }} />
                  <Area type="monotone" dataKey="gas_max" name="Gas Maks" stroke="#DC2626" fill="url(#gasGrad)" strokeWidth={2.5} />
                  <Area type="monotone" dataKey="gas_avg" name="Gas Rata-rata" stroke="#0284C7" fill="none" strokeWidth={2} />
                  <Area type="monotone" dataKey="gas_min" name="Gas Min" stroke="#059669" fill="none" strokeWidth={1.5} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Daily Stats Summary Table */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <h2 className="text-base font-extrabold text-slate-900 mb-4">Tabel Agregasi Statistik Harian</h2>
        <div className="overflow-x-auto">
          <table className="custom-table">
            <thead>
              <tr>
                <th>Tanggal</th>
                <th>Suhu Min</th>
                <th>Suhu Rata-rata</th>
                <th>Suhu Maks</th>
                <th>Gas Min</th>
                <th>Gas Rata-rata</th>
                <th>Gas Maks</th>
                <th>Kelembapan Rata-rata</th>
              </tr>
            </thead>
            <tbody>
              {stats.map((s) => (
                <tr key={s.date}>
                  <td className="font-mono text-xs font-bold text-slate-700">{s.date}</td>
                  <td className="font-mono">{s.temp_min} °C</td>
                  <td className="font-mono">{s.temp_avg} °C</td>
                  <td className="font-mono font-bold" style={{ color: s.temp_max >= 40 ? "#DC2626" : "#0F172A" }}>{s.temp_max} °C</td>
                  <td className="font-mono">{s.gas_min} PPM</td>
                  <td className="font-mono">{s.gas_avg} PPM</td>
                  <td className="font-mono font-extrabold" style={{ color: s.gas_max >= 2500 ? "#DC2626" : s.gas_max >= 1500 ? "#D97706" : "#0F172A" }}>{s.gas_max} PPM</td>
                  <td className="font-mono">{s.humidity_avg} %</td>
                </tr>
              ))}
              {!loading && stats.length === 0 && (
                <tr>
                  <td colSpan={8} className="text-center text-slate-400 py-8">
                    Belum ada data statistik pada periode ini
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* AI Predictive Insight Widget */}
      <div className="bg-gradient-to-br from-white to-sky-50/60 p-6 rounded-2xl border border-sky-200 shadow-2xs">
        <div className="flex items-center justify-between mb-4 border-b border-sky-100 pb-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-sky-600 flex items-center justify-center text-white font-bold shadow-xs">
              <Sparkles size={18} />
            </div>
            <div>
              <h3 className="font-extrabold text-slate-900 text-base">Wawasan Pemeliharaan Prediktif (AI)</h3>
              <span className="text-xs text-sky-700 font-semibold">Gemini 2.0 Flash Intelligence</span>
            </div>
          </div>
          <button
            className="btn-primary-blue text-xs py-2 px-4"
            onClick={fetchInsight}
            disabled={insightLoading}
          >
            {insightLoading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
            Hasilkan Analisis AI
          </button>
        </div>
        {insight ? (
          <div className="markdown-light text-sm text-slate-700 leading-relaxed pt-1">
            <ReactMarkdown>{insight}</ReactMarkdown>
          </div>
        ) : (
          <p className="text-sm text-slate-600 font-medium">
            Klik tombol <strong>Hasilkan Analisis AI</strong> untuk meminta analisis prediktif K3 berdasarkan tren data historis sensor.
          </p>
        )}
      </div>
    </div>
  );
}
