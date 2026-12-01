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
  ShieldAlert,
  TrendingUp,
  Gauge,
  Thermometer,
  CloudRain,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import ExportMenu from "@/components/ExportMenu";
import { MotionCard, MotionSection } from "@/components/MotionPrimitives";
import { apiFetch } from "@/lib/api";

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

function createDemoStats(): DailyStat[] {
  const values = [
    { temp_min: 27.1, temp_avg: 29.4, temp_max: 32.2, gas_min: 10, gas_avg: 281, gas_max: 1330, humidity_avg: 65.7 },
    { temp_min: 27.4, temp_avg: 29.8, temp_max: 33.1, gas_min: 11, gas_avg: 294, gas_max: 2210, humidity_avg: 64.1 },
    { temp_min: 27.6, temp_avg: 30.2, temp_max: 34.0, gas_min: 12, gas_avg: 341, gas_max: 3180, humidity_avg: 67.4 },
    { temp_min: 27.5, temp_avg: 29.9, temp_max: 32.8, gas_min: 9, gas_avg: 289, gas_max: 1475, humidity_avg: 66.3 },
    { temp_min: 27.8, temp_avg: 30.1, temp_max: 33.5, gas_min: 10, gas_avg: 306, gas_max: 5042, humidity_avg: 68.9 },
    { temp_min: 27.9, temp_avg: 30.4, temp_max: 34.1, gas_min: 10, gas_avg: 322, gas_max: 2790, humidity_avg: 71.2 },
    { temp_min: 31.3, temp_avg: 31.5, temp_max: 33.8, gas_min: 10, gas_avg: 308, gas_max: 5042, humidity_avg: 75.5 },
  ];
  const today = new Date();

  return values.map((value, index) => {
    const date = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - (values.length - index - 1)));
    return { date: date.toISOString().slice(0, 10), ...value };
  });
}

interface ZonesResponse {
  data: Array<{ name: string; location: string; device_ids: string[] }>;
  devices: Array<{ device_id: string; location: string }>;
}

export default function AnalyticsPage() {
  const [stats, setStats] = useState<DailyStat[]>([]);
  const [days, setDays] = useState(7);
  const [deviceId, setDeviceId] = useState("esp32-zone1");
  const [deviceOptions, setDeviceOptions] = useState<Array<{ value: string; label: string }>>([
    { value: "esp32-zone1", label: "esp32-zone1" },
  ]);
  const [thresholds, setThresholds] = useState({
    gas_warning_ppm: 1500,
    gas_critical_ppm: 2500,
    temp_warning_c: 35,
    temp_critical_c: 40,
  });
  const [loadedStatsKey, setLoadedStatsKey] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [isDemoData, setIsDemoData] = useState(false);
  const [insight, setInsight] = useState<string>("");
  const [insightLoading, setInsightLoading] = useState(false);
  const [error, setError] = useState("");

  const statsKey = `${deviceId}:${days}:${refreshKey}`;
  const loading = loadedStatsKey !== statsKey;

  useEffect(() => {
    let active = true;
    apiFetch<ZonesResponse>("/api/zones")
      .then(({ data, devices }) => {
        if (!active) return;
        const labelMap = new Map<string, string>();
        devices.forEach((d) => {
          labelMap.set(d.device_id, d.location ? `${d.device_id} — ${d.location}` : d.device_id);
        });
        data.forEach((z) => {
          z.device_ids.forEach((id) => {
            if (!labelMap.has(id)) {
              labelMap.set(id, z.location ? `${id} — ${z.name}` : id);
            }
          });
        });
        const opts = Array.from(labelMap.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([value, label]) => ({ value, label }));
        if (opts.length) {
          setDeviceOptions(opts);
          setDeviceId((curr) => (opts.some((o) => o.value === curr) ? curr : opts[0].value));
        }
      })
      .catch(() => {});

    apiFetch<typeof thresholds>("/api/config/current")
      .then((cfg) => {
        if (active) setThresholds(cfg);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const fetchInsight = async () => {
    setInsightLoading(true);
    try {
      const data = await apiFetch<{ insight?: string }>(
        `/api/ai/predictive?device_id=${encodeURIComponent(deviceId)}&days=${days}`,
      );
      setInsight(data.insight || "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Analisis gagal dimuat.");
    } finally {
      setInsightLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    apiFetch<{ data: DailyStat[] }>(
      `/api/telemetry/daily-stats?device_id=${encodeURIComponent(deviceId)}&days=${days}`,
    )
      .then((data) => {
        if (!active) return;
        const dailyStats = data.data || [];
        const useDemoData = deviceId === "esp32-zone1" && days === 7 && dailyStats.length < 7;
        setStats(useDemoData ? createDemoStats() : dailyStats);
        setIsDemoData(useDemoData);
        setError("");
      })
      .catch((err: unknown) => {
        if (!active) return;
        setStats([]);
        setIsDemoData(false);
        setError(err instanceof Error ? err.message : "Statistik gagal dimuat.");
      })
      .finally(() => {
        if (active) setLoadedStatsKey(statsKey);
      });

    return () => {
      active = false;
    };
  }, [deviceId, days, statsKey]);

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
    if (gasPeak >= thresholds.gas_critical_ppm || tempMax >= thresholds.temp_critical_c) risk = "Kritis";
    else if (gasPeak >= thresholds.gas_warning_ppm || tempMax >= thresholds.temp_warning_c) risk = "Waspada";

    const actions = [
      gasPeak >= thresholds.gas_warning_ppm ? "Periksa sumber gas mudah terbakar di area sampling; pembacaan MQ-2 hanya estimasi LPG." : "Indikasi MQ-2 di bawah ambang konfigurasi; ini tidak membuktikan area bebas gas.",
      tempMax >= thresholds.temp_warning_c ? "Lakukan pengecekan ventilasi dan beban kerja perangkat di area sensitif." : "Suhu operasional masih stabil untuk periode ini.",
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
  }, [stats, thresholds]);

  const buildAnalyticsExport = () => ({
    filenameBase: `rondadigital_${deviceId}_${days}hari_statistik`,
    sheetName: "Statistik Harian",
    title: `Analitik & Tren Sensor — ${deviceId}`,
    subtitle: `Periode: ${days} hari terakhir${isDemoData ? " — DATA SIMULASI UNTUK PRESENTASI" : ""}`,
    summary: [
      { label: "Suhu Maksimum (°C)", value: summary.tempMax.toFixed(1) },
      { label: "Gas Puncak (PPM)", value: summary.gasPeak },
      { label: "Kelembapan Rata-rata (%)", value: summary.humidityAvg.toFixed(1) },
      { label: "Level Risiko", value: summary.risk },
    ],
    headers: [
      "Tanggal",
      "Suhu Min (°C)",
      "Suhu Avg (°C)",
      "Suhu Max (°C)",
      "Estimasi LPG Min (PPM)",
      "Estimasi LPG Avg (PPM)",
      "Estimasi LPG Max (PPM)",
      "Kelembapan Avg (%)",
    ],
    rows: stats.map((row) => [
      row.date,
      row.temp_min,
      row.temp_avg,
      row.temp_max,
      row.gas_min,
      row.gas_avg,
      row.gas_max,
      row.humidity_avg,
    ]),
  });

  return (
    <div className="space-y-6">
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>}
      <div role="note" className="border-l-2 border-amber-400 pl-3 py-1 text-xs text-amber-900">
        MQ-2 memakai estimasi berbasis kurva LPG; data ini bukan pengukuran metana terkalibrasi atau alat keselamatan tersertifikasi.
      </div>
      {isDemoData && (
        <div role="note" className="border-l-2 border-sky-500 pl-3 py-1 text-xs font-semibold text-sky-900">
          Data simulasi 7 hari untuk presentasi — bukan hasil pembacaan sensor aktual.
        </div>
      )}
      <div className="flex flex-col md:flex-row md:items-center justify-end gap-4">
        <div className="flex flex-col sm:flex-row items-stretch gap-2">
          <select
            value={deviceId}
            onChange={(e) => {
              setDeviceId(e.target.value);
              setInsight("");
            }}
            className="border border-slate-200 bg-white text-sm text-slate-700 rounded-xl px-3 py-2 outline-none focus:border-sky-500"
          >
            {deviceOptions.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>

          <div className="flex items-center gap-2 bg-slate-100 p-1.5 rounded-xl border border-slate-200">
            <Calendar size={15} className="text-slate-500 ml-1" />
            {[7, 14, 30].map((d) => (
              <button
                key={d}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${days === d ? "bg-white text-sky-700 shadow-sm border border-slate-200" : "text-slate-600 hover:text-slate-900"}`}
                onClick={() => {
                  setDays(d);
                  setInsight("");
                }}
              >
                {d} Hari
              </button>
            ))}
            <button
              className="p-1 text-slate-500 hover:text-slate-800 transition-colors"
              onClick={() => setRefreshKey((current) => current + 1)}
              title="Perbarui Data"
            >
              <RefreshCw size={14} />
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <MotionCard delay={0.02} className="metric-card">
          <div className="metric-meta">
            <span>Suhu maksimum</span>
            <Thermometer size={16} className="text-rose-500" />
          </div>
          <div className="metric-value">{summary.tempMax.toFixed(1)} <span>°C</span></div>
        </MotionCard>

        <MotionCard delay={0.06} className="metric-card">
          <div className="metric-meta">
            <span>Gas puncak</span>
            <Gauge size={16} className="text-amber-500" />
          </div>
          <div className="metric-value">{summary.gasPeak.toLocaleString()} <span>PPM</span></div>
        </MotionCard>

        <MotionCard delay={0.1} className="metric-card">
          <div className="metric-meta">
            <span>Kelembapan rata-rata</span>
            <CloudRain size={16} className="text-sky-500" />
          </div>
          <div className="metric-value">{summary.humidityAvg.toFixed(1)} <span>%</span></div>
        </MotionCard>

        <MotionCard delay={0.14} className="metric-card">
          <div className="metric-meta">
            <span>Level risiko</span>
            <ShieldAlert size={16} className={summary.risk === "Kritis" ? "text-rose-500" : summary.risk === "Waspada" ? "text-amber-500" : "text-emerald-500"} />
          </div>
          <div
            className="metric-value"
            style={{
              color:
                summary.risk === "Kritis"
                  ? "#DC2626"
                  : summary.risk === "Waspada"
                    ? "#D97706"
                    : "#059669",
            }}
          >
            {summary.risk}
          </div>
        </MotionCard>
      </div>

      <MotionSection delay={0.16} className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="panel chart-panel">
          <div className="panel-head">
            <h2>Rentang Suhu Harian (°C)</h2>
            <TrendingUp size={16} className="text-rose-500" />
          </div>
          {loading ? (
            <div className="flex items-center justify-center h-[260px]">
              <Loader2 className="animate-spin text-sky-600" />
            </div>
          ) : (
            <div className="chart-wrap">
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
                  <YAxis domain={["auto", "auto"]} tick={{ fontSize: 11, fill: "#64748B" }} stroke="#CBD5E1" />
                  <Tooltip contentStyle={{ background: "#FFFFFF", borderRadius: 12, border: "1px solid #E2E8F0", boxShadow: "0 4px 12px rgba(0,0,0,0.05)" }} />
                  <Area type="monotone" dataKey="temp_max" name="Suhu Maks" stroke="#F43F5E" fill="url(#tempGrad)" strokeWidth={2.5} />
                  <Area type="monotone" dataKey="temp_avg" name="Suhu Rata-rata" stroke="#F59E0B" fill="none" strokeWidth={2} strokeDasharray="3 3" />
                  <Area type="monotone" dataKey="temp_min" name="Suhu Min" stroke="#0284C7" fill="none" strokeWidth={1.5} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="panel chart-panel">
          <div className="panel-head">
            <h2>Estimasi LPG Harian dari MQ-2 (PPM)</h2>
            <Gauge size={16} className="text-sky-500" />
          </div>
          {loading ? (
            <div className="flex items-center justify-center h-[260px]">
              <Loader2 className="animate-spin text-sky-600" />
            </div>
          ) : (
            <div className="chart-wrap">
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
      </MotionSection>

      <MotionSection delay={0.22} className="grid grid-cols-1 xl:grid-cols-[1.5fr_0.9fr] gap-6">
        <div className="panel p-5 overflow-hidden">
          <div className="panel-head">
            <h2>Tabel Agregasi Statistik Harian</h2>
            <ExportMenu
              disabled={!stats.length}
              label="Unduh (Excel / PDF)"
              getOptions={buildAnalyticsExport}
            />
          </div>
          <div className="overflow-x-auto">
            <table className="custom-table">
              <thead>
                <tr>
                  <th>Tanggal</th>
                  <th>Suhu Min</th>
                  <th>Suhu Avg</th>
                  <th>Suhu Max</th>
                  <th>Estimasi LPG Min</th>
                  <th>Estimasi LPG Avg</th>
                  <th>Estimasi LPG Max</th>
                  <th>Kelembapan</th>
                </tr>
              </thead>
              <tbody>
                {stats.map((s) => (
                  <tr key={s.date}>
                    <td className="font-mono text-xs font-bold text-slate-700">{s.date}</td>
                    <td className="font-mono">{s.temp_min} °C</td>
                    <td className="font-mono">{s.temp_avg} °C</td>
                    <td className="font-mono font-bold" style={{ color: s.temp_max >= thresholds.temp_critical_c ? "#DC2626" : s.temp_max >= thresholds.temp_warning_c ? "#D97706" : "#0F172A" }}>{s.temp_max} °C</td>
                    <td className="font-mono">{s.gas_min} PPM</td>
                    <td className="font-mono">{s.gas_avg} PPM</td>
                    <td className="font-mono font-extrabold" style={{ color: s.gas_max >= thresholds.gas_critical_ppm ? "#DC2626" : s.gas_max >= thresholds.gas_warning_ppm ? "#D97706" : "#0F172A" }}>{s.gas_max} PPM</td>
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

        <div className="panel p-5">
          <div className="panel-head">
            <h2>Rekomendasi operasional</h2>
            <ShieldAlert size={16} className="text-sky-600" />
          </div>
          <ul className="space-y-3 text-sm text-slate-600">
            {summary.actions.map((item, index) => (
              <li key={index} className="flex gap-3 border-l-2 border-sky-400 py-1 pl-3">
                <span>{item}</span>
              </li>
            ))}
          </ul>
            <div className="mt-5 border-t border-slate-200 pt-4 text-sm text-slate-700">
              <div className="font-semibold">Rata-rata gas periode ini</div>
              <div className="mt-1 text-xl font-extrabold">{summary.averageGas ? Math.round(summary.averageGas).toLocaleString() : 0} PPM</div>
          </div>
        </div>
      </MotionSection>

      <MotionSection delay={0.28} className="panel p-5">
        <div className="panel-head">
          <div>
            <h2>Analisis Prediktif AI</h2>
            <p>Ringkasan tren dan potensi anomali untuk {deviceId} ({days} hari terakhir)</p>
          </div>
          <button
            className="btn-primary-blue text-xs py-2 px-4"
            onClick={fetchInsight}
            disabled={insightLoading || isDemoData}
            title={isDemoData ? "Analisis AI tidak tersedia untuk data simulasi." : undefined}
          >
            {insightLoading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
            Analisis
          </button>
        </div>
        {insight ? (
          <div className="markdown-light text-sm text-slate-700 leading-relaxed pt-1">
            <ReactMarkdown>{insight}</ReactMarkdown>
          </div>
        ) : isDemoData ? (
          <p className="text-xs text-slate-400">Analisis AI dinonaktifkan saat data simulasi ditampilkan.</p>
        ) : (
          <p className="text-xs text-slate-400">Klik tombol Analisis untuk menghasilkan ringkasan prediktif berbasis AI.</p>
        )}
      </MotionSection>
    </div>
  );
}
