"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  Calendar,
  RefreshCw,
  Loader2,
  BarChart3,
  Sparkles,
  ShieldAlert,
  Download,
  TrendingUp,
  Gauge,
  Thermometer,
  CloudRain,
} from "lucide-react";
import ReactMarkdown from "react-markdown";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

interface DailyStat {
  date: string;
  temp_min: number;
  temp_max: number;
  temp_avg: number;
  gas_min: number;
  gas_max: number;
  gas_avg: number;
  humidity_avg: number;
}

const DEVICE_OPTIONS = [
  { value: "esp32-zone1", label: "Zone 1 - Area Produksi" },
  { value: "esp32-zone2", label: "Zone 2 - Area Penyimpanan" },
  { value: "esp32-zone3", label: "Zone 3 - Area Boiler" },
];

export default function AnalyticsPage() {
  const [stats, setStats] = useState<DailyStat[]>([]);
  const [days, setDays] = useState(7);
  const [deviceId, setDeviceId] = useState("esp32-zone1");
  const [loading, setLoading] = useState(false);
  const [insight, setInsight] = useState<string>("");
  const [insightLoading, setInsightLoading] = useState(false);

  const fetchStats = async () => {
    setLoading(true);
    try {
      const url = `${API_URL}/api/telemetry/daily-stats?device_id=${encodeURIComponent(deviceId)}&days=${days}`;
      const res = await fetch(url);
      const data = await res.json();
      setStats(data.data || []);
    } finally {
      setLoading(false);
    }
  };

  const fetchInsight = async () => {
    setInsightLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/ai/predictive?device_id=${encodeURIComponent(deviceId)}`);
      const data = await res.json();
      setInsight(data.insight || "");
    } finally {
      setInsightLoading(false);
    }
  };

  const downloadCsv = () => {
    if (!stats.length) return;

    const header = [
      "Tanggal",
      "Suhu Min (°C)",
      "Suhu Avg (°C)",
      "Suhu Max (°C)",
      "Gas Min (PPM)",
      "Gas Avg (PPM)",
      "Gas Max (PPM)",
      "Kelembapan Avg (%)",
    ];

    const rows = stats.map((row) => [
      row.date,
      row.temp_min,
      row.temp_avg,
      row.temp_max,
      row.gas_min,
      row.gas_avg,
      row.gas_max,
      row.humidity_avg,
    ]);

    const csv = [header, ...rows]
      .map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rondadigital_${deviceId}_${days}days_stats.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    fetchStats();
  }, [deviceId, days]);

  const summary = useMemo(() => {
    if (!stats.length) {
      return {
        tempMax: 0,
        gasPeak: 0,
        humidityAvg: 0,
        risk: "Belum ada data",
        actions: ["Menunggu data sensor terbaru untuk analisis awal."],
      };
    }

    const tempMax = Math.max(...stats.map((item) => item.temp_max));
    const gasPeak = Math.max(...stats.map((item) => item.gas_max));
    const humidityAvg = stats.reduce((acc, item) => acc + item.humidity_avg, 0) / stats.length;
    const averageGas = stats.reduce((acc, item) => acc + item.gas_avg, 0) / stats.length;

    let risk = "Normal";
    if (gasPeak >= 2500 || tempMax >= 40) risk = "Kritis";
    else if (gasPeak >= 1500 || tempMax >= 35) risk = "Waspada";

    const actions = [
      gasPeak >= 1500 ? "Periksa kebocoran gas di titik sampling untuk mengurangi akumulasi metana." : "Kondisi gas masih dalam batas aman untuk operasi harian.",
      tempMax >= 35 ? "Lakukan pengecekan ventilasi dan beban kerja perangkat di area sensitif." : "Suhu operasional masih stabil untuk periode ini.",
      humidityAvg > 70 ? "Cek sirkulasi udara karena kelembaban tinggi dapat memengaruhi akurasi sensor." : "Kelembaban masih dalam rentang kontrol yang sehat.",
    ];

    return {
      tempMax,
      gasPeak,
      humidityAvg,
      risk,
      actions,
      averageGas,
    };
  }, [stats]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Analitik &amp; Riwayat Tren Telemetri</h1>
          <p className="text-xs font-semibold text-slate-500 mt-1 flex items-center gap-2">
            <BarChart3 size={14} className="text-sky-600" />
            Agregasi statistik harian, deteksi risiko, dan insight K3 berbasis data historis
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch gap-2">
          <select
            value={deviceId}
            onChange={(e) => setDeviceId(e.target.value)}
            className="border border-slate-200 bg-slate-50 text-sm text-slate-700 rounded-xl px-3 py-2 outline-none focus:border-sky-500"
          >
            {DEVICE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>

          <div className="flex items-center gap-2 bg-slate-100 p-1.5 rounded-xl border border-slate-200">
            <Calendar size={15} className="text-slate-500 ml-1" />
            {[7, 14, 30].map((d) => (
              <button
                key={d}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${days === d ? "bg-white text-sky-700 shadow-sm border border-slate-200" : "text-slate-600 hover:text-slate-900"}`}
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
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            <span>Suhu maksimum</span>
            <Thermometer size={16} className="text-rose-500" />
          </div>
          <div className="mt-3 text-2xl font-extrabold text-slate-900">{summary.tempMax.toFixed(1)} <span className="text-sm text-slate-500">°C</span></div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            <span>Gas puncak</span>
            <Gauge size={16} className="text-amber-500" />
          </div>
          <div className="mt-3 text-2xl font-extrabold text-slate-900">{summary.gasPeak.toLocaleString()} <span className="text-sm text-slate-500">PPM</span></div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            <span>Kelembapan rata-rata</span>
            <CloudRain size={16} className="text-sky-500" />
          </div>
          <div className="mt-3 text-2xl font-extrabold text-slate-900">{summary.humidityAvg.toFixed(1)} <span className="text-sm text-slate-500">%</span></div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            <span>Level risiko</span>
            <ShieldAlert size={16} className={summary.risk === "Kritis" ? "text-rose-500" : summary.risk === "Waspada" ? "text-amber-500" : "text-emerald-500"} />
          </div>
          <div className={`mt-3 text-xl font-extrabold ${summary.risk === "Kritis" ? "text-rose-600" : summary.risk === "Waspada" ? "text-amber-600" : "text-emerald-600"}`}>
            {summary.risk}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
            <h2 className="text-base font-extrabold text-slate-900">Rentang Suhu Harian (°C)</h2>
            <TrendingUp size={16} className="text-rose-500" />
          </div>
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

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
            <h2 className="text-base font-extrabold text-slate-900">Kadar Gas Metana Harian (PPM)</h2>
            <Gauge size={16} className="text-sky-500" />
          </div>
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

      <div className="grid grid-cols-1 xl:grid-cols-[1.5fr_0.9fr] gap-6">
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-extrabold text-slate-900">Tabel Agregasi Statistik Harian</h2>
            <button
              type="button"
              onClick={downloadCsv}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <Download size={14} />
              Export CSV
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="custom-table">
              <thead>
                <tr>
                  <th>Tanggal</th>
                  <th>Suhu Min</th>
                  <th>Suhu Avg</th>
                  <th>Suhu Max</th>
                  <th>Gas Min</th>
                  <th>Gas Avg</th>
                  <th>Gas Max</th>
                  <th>Kelembapan</th>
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
                      Belum ada data statistik pada periode ini.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
            <h2 className="text-base font-extrabold text-slate-900">Rekomendasi operasional</h2>
            <ShieldAlert size={16} className="text-sky-600" />
          </div>
          <ul className="space-y-3 text-sm text-slate-600">
            {summary.actions.map((item, index) => (
              <li key={index} className="flex gap-3 rounded-xl bg-slate-50 border border-slate-200 p-3">
                <span className="mt-1 h-2.5 w-2.5 rounded-full bg-sky-500 shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
          <div className="mt-5 rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-800">
            <div className="font-bold">Rata-rata gas periode ini</div>
            <div className="mt-1 text-xl font-extrabold">{summary.averageGas ? summary.averageGas.toLocaleString() : 0} PPM</div>
          </div>
        </div>
      </div>

      <div className="bg-gradient-to-br from-white to-sky-50/60 p-6 rounded-2xl border border-sky-200 shadow-sm">
        <div className="flex items-center justify-between mb-4 border-b border-sky-100 pb-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-sky-600 flex items-center justify-center text-white font-bold shadow-sm">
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
