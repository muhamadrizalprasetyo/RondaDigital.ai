"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from "recharts";
import { Loader2, RefreshCw } from "lucide-react";
import ExportMenu from "@/components/ExportMenu";
import { MotionCard, MotionSection } from "@/components/MotionPrimitives";
import { apiFetch } from "@/lib/api";

interface ReportDay {
  date: string;
  samples: number;
  temp_min: number;
  temp_max: number;
  temp_avg: number;
  gas_max: number;
  gas_avg: number;
  humidity_avg: number;
  simulated?: boolean;
}

interface Report {
  device_id: string;
  days: number;
  is_demo?: boolean;
  summary: {
    samples: number;
    temp_min: number;
    temp_max: number;
    temp_avg: number;
    gas_max: number;
    gas_avg: number;
    humidity_avg: number;
    incidents: number;
    open_incidents: number;
  };
  daily: ReportDay[];
}

const DEMO_DAILY_VALUES = [
  { samples: 318, temp_min: 26.8, temp_avg: 29.1, temp_max: 32.0, gas_max: 1280, gas_avg: 246, humidity_avg: 66.8 },
  { samples: 342, temp_min: 27.1, temp_avg: 29.5, temp_max: 32.7, gas_max: 1760, gas_avg: 281, humidity_avg: 65.2 },
  { samples: 367, temp_min: 27.4, temp_avg: 29.8, temp_max: 33.2, gas_max: 2210, gas_avg: 296, humidity_avg: 64.7 },
  { samples: 331, temp_min: 27.0, temp_avg: 29.3, temp_max: 32.4, gas_max: 1395, gas_avg: 257, humidity_avg: 67.1 },
  { samples: 389, temp_min: 27.6, temp_avg: 30.1, temp_max: 34.0, gas_max: 3180, gas_avg: 342, humidity_avg: 68.5 },
  { samples: 354, temp_min: 27.3, temp_avg: 29.7, temp_max: 33.1, gas_max: 1540, gas_avg: 288, humidity_avg: 69.2 },
  { samples: 402, temp_min: 27.8, temp_avg: 30.2, temp_max: 34.2, gas_max: 5042, gas_avg: 361, humidity_avg: 70.4 },
  { samples: 376, temp_min: 27.5, temp_avg: 29.9, temp_max: 33.6, gas_max: 2475, gas_avg: 317, humidity_avg: 68.8 },
  { samples: 345, temp_min: 27.2, temp_avg: 29.6, temp_max: 32.9, gas_max: 1670, gas_avg: 274, humidity_avg: 67.6 },
  { samples: 418, temp_min: 28.0, temp_avg: 30.5, temp_max: 34.5, gas_max: 2790, gas_avg: 386, humidity_avg: 71.3 },
  { samples: 393, temp_min: 27.7, temp_avg: 30.0, temp_max: 33.7, gas_max: 1840, gas_avg: 325, humidity_avg: 72.1 },
  { samples: 361, temp_min: 27.4, temp_avg: 29.8, temp_max: 33.0, gas_max: 1430, gas_avg: 292, humidity_avg: 69.5 },
  { samples: 429, temp_min: 28.1, temp_avg: 30.7, temp_max: 34.7, gas_max: 3410, gas_avg: 412, humidity_avg: 73.2 },
  { samples: 384, temp_min: 27.6, temp_avg: 30.1, temp_max: 33.8, gas_max: 2077, gas_avg: 309, humidity_avg: 75.5 },
];

function addDemoHistory(report: Report): Report {
  if (report.days !== 14 || report.daily.length >= 14) return report;

  const today = new Date();
  const demoDays = DEMO_DAILY_VALUES.map((values, index): ReportDay => {
    const date = new Date(Date.UTC(
      today.getUTCFullYear(),
      today.getUTCMonth(),
      today.getUTCDate() - (DEMO_DAILY_VALUES.length - index - 1),
    )).toISOString().slice(0, 10);
    return { date, ...values, simulated: true };
  });
  const actualByDate = new Map(report.daily.map((day) => [day.date, day]));
  const daily = demoDays.map((day) => actualByDate.get(day.date) ?? day);
  const samples = daily.reduce((total, day) => total + day.samples, 0);
  const weightedAverage = (value: (day: ReportDay) => number) => (
    samples
      ? daily.reduce((total, day) => total + value(day) * day.samples, 0) / samples
      : 0
  );
  const roundToOneDecimal = (value: number) => Math.round(value * 10) / 10;

  return {
    ...report,
    is_demo: true,
    daily,
    summary: {
      ...report.summary,
      samples,
      temp_min: Math.min(...daily.map((day) => day.temp_min)),
      temp_max: Math.max(...daily.map((day) => day.temp_max)),
      temp_avg: roundToOneDecimal(weightedAverage((day) => day.temp_avg)),
      gas_max: Math.max(...daily.map((day) => day.gas_max)),
      gas_avg: Math.round(weightedAverage((day) => day.gas_avg)),
      humidity_avg: roundToOneDecimal(weightedAverage((day) => day.humidity_avg)),
    },
  };
}

interface ZonesResponse {
  data: Array<{ device_ids: string[] }>;
  devices: Array<{ device_id: string }>;
}

const buildReportExport = (report: Report) => ({
  filenameBase: `laporan_${report.device_id}_${report.days}hari`,
  sheetName: "Laporan Harian",
  title: `Laporan Telemetri & Insiden — ${report.device_id}`,
  subtitle: `Periode: ${report.days} hari terakhir${report.is_demo ? " — termasuk data simulasi" : ""}`,
  summary: [
    { label: "Total Sampel", value: report.summary.samples },
    { label: "Suhu Min / Avg / Maks (°C)", value: `${report.summary.temp_min} / ${report.summary.temp_avg} / ${report.summary.temp_max}` },
    { label: "Gas Avg / Maks (PPM)", value: `${report.summary.gas_avg} / ${report.summary.gas_max}` },
    { label: "Kelembapan Rata-rata (%)", value: report.summary.humidity_avg },
    { label: "Insiden Aktif / Total", value: `${report.summary.open_incidents} / ${report.summary.incidents}` },
  ],
  headers: ["Tanggal", "Sumber data", "Sampel", "Suhu min (°C)", "Suhu rata-rata (°C)", "Suhu maks (°C)", "Gas rata-rata (PPM)", "Gas maks (PPM)", "Kelembapan rata-rata (%)"],
  rows: report.daily.map((day) => [
    day.date, day.simulated ? "Simulasi" : "Sensor aktual", day.samples, day.temp_min, day.temp_avg, day.temp_max,
    day.gas_avg, day.gas_max, day.humidity_avg,
  ]),
});

export default function ReportsPage() {
  const [deviceId, setDeviceId] = useState("");
  const [deviceIds, setDeviceIds] = useState<string[]>([]);
  const [days, setDays] = useState(14);
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<ZonesResponse>("/api/zones")
      .then(({ data, devices }) => {
        const ids = Array.from(new Set([
          ...devices.map((device) => device.device_id),
          ...data.flatMap((zone) => zone.device_ids),
        ])).sort();
        setDeviceIds(ids);
        setDeviceId((current) => current || ids[0] || "");
        if (!ids.length) setLoading(false);
      })
      .catch((err: Error) => {
        setError(err.message);
        setLoading(false);
      });
  }, []);

  const loadReport = useCallback(async () => {
    if (!deviceId) return;
    try {
      const result = await apiFetch<Report>(
        `/api/reports?device_id=${encodeURIComponent(deviceId)}&days=${days}`,
      );
      setError("");
      setReport(addDemoHistory(result));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Laporan gagal dimuat.");
    } finally {
      setLoading(false);
    }
  }, [deviceId, days]);

  useEffect(() => {
    if (!deviceId) return;
    let active = true;
    apiFetch<Report>(
      `/api/reports?device_id=${encodeURIComponent(deviceId)}&days=${days}`,
    )
      .then((result) => {
        if (!active) return;
        setError("");
        setReport(addDemoHistory(result));
      })
      .catch((err: Error) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [deviceId, days]);

  const averageCards = useMemo(() => {
    if (!report) return [];
    return [
      { label: "Jumlah sampel", value: report.summary.samples.toLocaleString(), unit: "" },
      { label: "Suhu maksimum", value: report.summary.temp_max.toFixed(1), unit: "°C" },
      { label: "Gas maksimum", value: report.summary.gas_max.toLocaleString(), unit: "PPM" },
      { label: "Insiden (Aktif / Total)", value: `${report.summary.open_incidents} / ${report.summary.incidents}`, unit: "" },
    ];
  }, [report]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-end gap-3">
        <select
          value={deviceId}
          onChange={(event) => {
            setLoading(true);
            setDeviceId(event.target.value);
          }}
          disabled={!deviceIds.length}
          className="border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-sky-500 whitespace-nowrap"
          aria-label="Perangkat"
        >
          {deviceIds.length ? deviceIds.map((id) => <option key={id} value={id}>{id}</option>) : <option value="">Tidak ada perangkat</option>}
        </select>
        <select
          value={days}
          onChange={(event) => {
            setLoading(true);
            setDays(Number(event.target.value));
          }}
          className="border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-sky-500 whitespace-nowrap"
          aria-label="Rentang laporan"
        >
          {[7, 14, 30, 90].map((period) => <option key={period} value={period}>{period} hari</option>)}
        </select>
        <button type="button" onClick={() => {
          setLoading(true);
          void loadReport();
        }} disabled={loading || !deviceId} className="btn-secondary-white px-3 py-2 text-xs">
          <RefreshCw size={14} /> Muat ulang
        </button>
      </div>

      {error && <div role="alert" className="border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>}

      {loading ? (
        <div className="flex h-48 items-center justify-center"><Loader2 className="animate-spin text-sky-600" /></div>
      ) : !report ? (
        <div className="panel p-8 text-center text-sm text-slate-500">Belum ada perangkat dengan data.</div>
      ) : (
        <>
          {report.is_demo && (
            <div role="note" className="border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              Data 14 hari ini memuat nilai simulasi untuk tanggal tanpa histori sensor. Data simulasi bukan hasil pembacaan aktual; tanggal yang memiliki data sensor tetap menggunakan data asli.
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {averageCards.map((card, index) => (
              <MotionCard key={card.label} delay={0.03 * index} className="metric-card">
                <div className="metric-meta"><span>{card.label}</span></div>
                <div className="metric-value">{card.value} <span>{card.unit}</span></div>
              </MotionCard>
            ))}
          </div>

          <MotionSection delay={0.14} className="panel chart-panel">
            <div className="panel-head">
              <h2>Telemetri harian · {deviceId}</h2>
              <ExportMenu
                disabled={!report.daily.length}
                label="Unduh (Excel / PDF)"
                getOptions={() => buildReportExport(report)}
              />
            </div>
            {report.daily.length ? (
              <div className="chart-wrap">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={report.daily} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 10, fill: "#64748B" }} />
                    <YAxis yAxisId="temp" tick={{ fontSize: 10, fill: "#64748B" }} />
                    <YAxis yAxisId="gas" orientation="right" tick={{ fontSize: 10, fill: "#64748B" }} />
                    <Tooltip />
                    <Bar yAxisId="gas" dataKey="gas_max" name="Gas maks (PPM)" fill="#0EA5E9" radius={[3, 3, 0, 0]} />
                    <Line yAxisId="temp" dataKey="temp_avg" name="Suhu rata-rata (°C)" stroke="#E11D48" strokeWidth={2} dot={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            ) : <div className="py-12 text-center text-sm text-slate-500">Belum ada data pada rentang ini.</div>}
          </MotionSection>

          <MotionSection delay={0.2} className="panel overflow-hidden">
            <div className="overflow-x-auto">
              <table className="custom-table">
                <thead><tr><th>Tanggal</th><th>Sumber data</th><th>Sampel</th><th>Suhu min</th><th>Suhu rata-rata</th><th>Suhu maks</th><th>Gas rata-rata</th><th>Gas maks</th><th>Kelembapan</th></tr></thead>
                <tbody>
                  {report.daily.map((day) => (
                    <tr key={day.date}>
                      <td className="font-mono text-xs font-bold text-slate-700">{day.date}</td>
                      <td className={day.simulated ? "text-amber-700 font-semibold" : "text-slate-600"}>
                        {day.simulated ? "Simulasi" : "Sensor aktual"}
                      </td>
                      <td className="font-mono">{day.samples}</td>
                      <td className="font-mono">{day.temp_min} °C</td>
                      <td className="font-mono">{day.temp_avg} °C</td>
                      <td className="font-mono font-bold">{day.temp_max} °C</td>
                      <td className="font-mono">{day.gas_avg.toLocaleString()} PPM</td>
                      <td className="font-mono font-bold">{day.gas_max.toLocaleString()} PPM</td>
                      <td className="font-mono">{day.humidity_avg} %</td>
                    </tr>
                  ))}
                  {!report.daily.length && <tr><td colSpan={9} className="py-8 text-center text-slate-500">Belum ada data pada rentang ini.</td></tr>}
                </tbody>
              </table>
            </div>
          </MotionSection>
        </>
      )}
    </div>
  );
}
