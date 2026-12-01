"use client";

import { useEffect, useState } from "react";
import {
  ComposedChart, Line, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, ReferenceLine,
} from "recharts";
import { Thermometer, Droplets, Wind, RefreshCw, AlertTriangle, X } from "lucide-react";
import Link from "next/link";
import GaugeMeter from "@/components/GaugeMeter";
import StatusBadge from "@/components/StatusBadge";
import ExportMenu from "@/components/ExportMenu";
import { MotionCard, MotionSection } from "@/components/MotionPrimitives";
import { apiFetch, apiStream } from "@/lib/api";

const MAX_CHART_POINTS = 60;

interface TelemetryPoint {
  ts: string;
  temperature: number;
  humidity: number;
  gas_ppm: number;
  status: string;
  time?: string;
}

interface StreamMessage {
  type: string;
  ts?: string;
  device_id?: string;
  temperature?: number;
  humidity?: number;
  gas_ppm?: number;
  status?: string;
  trigger_reason?: string;
}

interface ChartTooltipItem {
  dataKey?: string | number;
  color?: string;
  name?: string;
  value?: string | number;
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: ChartTooltipItem[];
  label?: string | number;
}

const CustomTooltip = ({ active, payload, label }: ChartTooltipProps) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-slate-900 text-white p-2.5 rounded-md text-xs font-mono shadow-md min-w-[150px]">
      <div className="text-slate-400 mb-1 text-[11px]">{label}</div>
      {payload.map((p, index) => (
        <div key={`${p.dataKey ?? p.name ?? "series"}-${index}`} className="flex justify-between gap-3 py-0.5">
          <span style={{ color: p.color }}>{p.name}:</span>
          <span className="font-bold">
            {typeof p.value === "number" ? p.value.toFixed(1) : p.value}
          </span>
        </div>
      ))}
    </div>
  );
};

export default function DashboardPage() {
  const [data, setData] = useState<TelemetryPoint[]>([]);
  const [latest, setLatest] = useState<TelemetryPoint | null>(null);
  const [connected, setConnected] = useState(false);
  const [lastUpdate, setLastUpdate] = useState<string>("");
  const [loadError, setLoadError] = useState("");
  const [liveAlert, setLiveAlert] = useState<StreamMessage | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [activeConfig, setActiveConfig] = useState({
    gas_warning_ppm: 1500,
    gas_critical_ppm: 2500,
    temp_warning_c: 35,
    temp_critical_c: 40,
  });
  useEffect(() => {
    let active = true;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let streamController: AbortController | undefined;

    apiFetch<typeof activeConfig>("/api/config/current")
      .then((c) => {
        if (active) {
          setActiveConfig({
            gas_warning_ppm: c.gas_warning_ppm,
            gas_critical_ppm: c.gas_critical_ppm,
            temp_warning_c: c.temp_warning_c,
            temp_critical_c: c.temp_critical_c,
          });
        }
      })
      .catch((error: Error) => {
        if (active) setLoadError(error.message);
      });

    apiFetch<{ data: Array<{
      timestamp: string;
      metrics?: { temperature?: number; humidity?: number; gas_ppm?: number };
      status?: string;
    }> }>("/api/telemetry?limit=60")
      .then((res) => {
        if (active && res.data?.length) {
          const points: TelemetryPoint[] = res.data.map((d) => ({
            ts: d.timestamp,
            temperature: d.metrics?.temperature ?? 0,
            humidity: d.metrics?.humidity ?? 0,
            gas_ppm: d.metrics?.gas_ppm ?? 0,
            status: d.status ?? "NORMAL",
            time: new Date(d.timestamp).toLocaleTimeString("id-ID", {
              hour: "2-digit", minute: "2-digit", second: "2-digit",
            }),
          }));
          setData(points);
          const newest = points[points.length - 1];
          setLatest(newest);
          setLastUpdate(
            new Date(newest.ts).toLocaleTimeString("id-ID", {
              hour: "2-digit", minute: "2-digit", second: "2-digit",
            }),
          );
        }
      })
      .catch((error: Error) => {
        if (active) setLoadError(error.message);
      });

    const handleMessage = (msg: StreamMessage) => {
      if (!active) return;
      if (msg.type === "alert") {
        setLiveAlert(msg);
        return;
      }
      if (msg.type !== "telemetry" || !msg.ts) return;
      const point: TelemetryPoint = {
        ts: msg.ts,
        temperature: msg.temperature ?? 0,
        humidity: msg.humidity ?? 0,
        gas_ppm: msg.gas_ppm ?? 0,
        status: msg.status ?? "UNKNOWN",
        time: new Date(msg.ts).toLocaleTimeString("id-ID", {
          hour: "2-digit", minute: "2-digit", second: "2-digit",
        }),
      };
      setLatest(point);
      setLastUpdate(new Date().toLocaleTimeString("id-ID"));
      setData((prev) => {
        const next = [...prev, point];
        return next.length > MAX_CHART_POINTS
          ? next.slice(next.length - MAX_CHART_POINTS)
          : next;
      });
    };

    const connect = async () => {
      streamController = new AbortController();
      try {
        await apiStream<StreamMessage>(
          "/api/stream",
          handleMessage,
          () => {
            if (active) {
              setConnected(true);
              setLoadError("");
            }
          },
          streamController.signal,
        );
      } catch (error) {
        if (!active || streamController.signal.aborted) return;
        setLoadError(error instanceof Error ? error.message : "Stream telemetri terputus.");
      }
      if (active) {
        setConnected(false);
        retryTimer = setTimeout(() => void connect(), 5000);
      }
    };

    void connect();
    const clockTimer = setInterval(() => setNow(Date.now()), 5000);
    return () => {
      active = false;
      streamController?.abort();
      if (retryTimer) clearTimeout(retryTimer);
      clearInterval(clockTimer);
    };
  }, []);

  const hasFreshData = Boolean(latest && now - Date.parse(latest.ts) <= 60_000);
  const temp = hasFreshData ? latest?.temperature : undefined;
  const humidity = hasFreshData ? latest?.humidity : undefined;
  const gas = hasFreshData ? latest?.gas_ppm : undefined;
  const status = hasFreshData ? latest?.status ?? "UNKNOWN" : "UNKNOWN";

  const buildDashboardExport = () => ({
    filenameBase: `rondadigital_telemetri_${new Date().toISOString().slice(0, 10)}`,
    sheetName: "Telemetri Terbaru",
    title: "Log Pembacaan Telemetri Terbaru",
    subtitle: `${data.length} sampel terbaru`,
    headers: ["Waktu (ISO)", "Waktu (WIB)", "Suhu (°C)", "Kelembapan (%)", "Gas MQ-2 Estimasi LPG (PPM)", "Status"],
    rows: data.map((d) => [d.ts, d.time || "", Number(d.temperature.toFixed(1)), Math.round(d.humidity), d.gas_ppm, d.status]),
  });

  return (
    <div className="space-y-5">
      {loadError && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {loadError}
        </div>
      )}
      {liveAlert && (
        <div
          role="alert"
          className="rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle size={16} className="text-rose-600 shrink-0" />
            <span>
              <strong>Peringatan {liveAlert.status}:</strong>{" "}
              {liveAlert.device_id || "esp32-zone1"} — Gas {liveAlert.gas_ppm ?? 0} PPM, Suhu{" "}
              {typeof liveAlert.temperature === "number" ? liveAlert.temperature.toFixed(1) : "—"} °C.{" "}
              <Link href="/alerts" className="underline font-semibold hover:text-rose-950">
                Lihat Log Insiden
              </Link>
            </span>
          </div>
          <button
            type="button"
            onClick={() => setLiveAlert(null)}
            className="text-rose-500 hover:text-rose-800 p-1"
            aria-label="Tutup peringatan"
          >
            <X size={15} />
          </button>
        </div>
      )}
      <div className="flex justify-end">
        <div className="status-row">
          <StatusBadge status={status} pulse={true} size="md" />
          <span className="inline-status">
            <span className={`status-dot ${connected ? "online" : "offline"}`} />
            {connected ? "SSE Terhubung" : "Terputus"}
          </span>
          {!hasFreshData && <span className="timestamp-pill">Data sensor tidak tersedia/kedaluwarsa</span>}
          {lastUpdate && (
            <span className="timestamp-pill">
              <RefreshCw size={11} />
              {lastUpdate}
            </span>
          )}
        </div>
      </div>

      <div role="note" className="border-l-2 border-amber-400 pl-3 py-1 text-xs text-amber-900">
        Sensor MQ-2 menampilkan estimasi berbasis kurva LPG, bukan kadar metana terkalibrasi atau alat keselamatan tersertifikasi.
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <MotionCard delay={0.02} className="metric-card">
          <div className="metric-meta">
            <span>Suhu Udara</span>
            <Thermometer size={16} className="metric-icon rose" />
          </div>
          <div className="metric-value">
            {temp === undefined ? "—" : temp.toFixed(1)} <span>°C</span>
          </div>
        </MotionCard>

        <MotionCard delay={0.07} className="metric-card">
          <div className="metric-meta">
            <span>Kelembapan</span>
            <Droplets size={16} className="metric-icon sky" />
          </div>
          <div className="metric-value">
            {humidity === undefined ? "—" : humidity.toFixed(0)} <span>%</span>
          </div>
        </MotionCard>

        <MotionCard delay={0.12} className="metric-card">
          <div className="metric-meta">
            <span>Gas MQ-2 (estimasi LPG)</span>
            <Wind size={16} className={gas !== undefined && gas >= activeConfig.gas_critical_ppm ? "metric-icon rose" : gas !== undefined && gas >= activeConfig.gas_warning_ppm ? "metric-icon amber" : "metric-icon sky"} />
          </div>
          <div className="metric-value">
            {gas === undefined ? "—" : gas.toLocaleString()} <span>PPM</span>
          </div>
        </MotionCard>
      </div>

      <MotionSection delay={0.16} className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="panel chart-panel lg:col-span-2">
          <div className="panel-head">
            <div>
              <h2>Grafik Tren Telemetri</h2>
            </div>
            <div className="legend-row">
              <span className="legend-item rose">Suhu</span>
              <span className="legend-item sky">Kelembapan</span>
              <span className="legend-item slate">Estimasi LPG</span>
            </div>
          </div>
          <div className="chart-wrap">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data} margin={{ top: 5, right: 5, left: -15, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="time" tick={{ fontSize: 10, fill: "#64748B" }} stroke="#E2E8F0" />
                <YAxis yAxisId="left" domain={[0, 100]} tick={{ fontSize: 10, fill: "#64748B" }} stroke="#E2E8F0" />
                <YAxis yAxisId="right" domain={[0, 5000]} orientation="right" tick={{ fontSize: 10, fill: "#64748B" }} stroke="#E2E8F0" />
                <Tooltip content={<CustomTooltip />} />
                <ReferenceLine yAxisId="right" y={activeConfig.gas_critical_ppm} stroke="#EF4444" strokeDasharray="3 3" label={{ value: `${activeConfig.gas_critical_ppm} PPM`, fill: '#EF4444', fontSize: 10 }} />
                <ReferenceLine yAxisId="right" y={activeConfig.gas_warning_ppm} stroke="#F59E0B" strokeDasharray="3 3" label={{ value: `${activeConfig.gas_warning_ppm} PPM`, fill: '#F59E0B', fontSize: 10 }} />
                <Bar yAxisId="right" dataKey="gas_ppm" name="MQ-2 (estimasi LPG)" fill="#DDE7F2" radius={[3, 3, 0, 0]} barSize={9} />
                <Line yAxisId="left" type="monotone" dataKey="temperature" name="Suhu Udara" stroke="#E11D48" strokeWidth={2} dot={false} />
                <Line yAxisId="left" type="monotone" dataKey="humidity" name="Kelembapan" stroke="#0EA5E9" strokeWidth={1.6} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel gauge-panel">
          <div className="panel-head centered">
            <h2>Pembacaan MQ-2</h2>
          </div>
          <GaugeMeter
            value={gas ?? null}
            min={0}
            max={Math.max(5000, activeConfig.gas_critical_ppm + 500)}
            warningThreshold={activeConfig.gas_warning_ppm}
            criticalThreshold={activeConfig.gas_critical_ppm}
            unit="PPM"
            label="Estimasi LPG (PPM)"
            size={180}
          />
          <div className="threshold-box">
            <div className="threshold-row">
              <span>Waspada</span>
              <strong className="text-amber-600">{activeConfig.gas_warning_ppm.toLocaleString()} PPM</strong>
            </div>
            <div className="threshold-row">
              <span>Bahaya</span>
              <strong className="text-rose-600">{activeConfig.gas_critical_ppm.toLocaleString()} PPM</strong>
            </div>
          </div>
        </div>
      </MotionSection>


      {/* Data Table */}
      {data.length > 0 && (
        <MotionSection delay={0.22} className="panel overflow-hidden">
          <div className="panel-head px-5 pt-4 pb-3 mb-0">
            <h2>Tabel Pembacaan Terbaru</h2>
            <ExportMenu
              disabled={!data.length}
              label="Unduh Data"
              getOptions={buildDashboardExport}
            />
          </div>
          <div className="overflow-x-auto">
            <table className="custom-table">
              <thead>
                <tr>
                  <th>Waktu (WIB)</th>
                  <th>Suhu</th>
                  <th>Kelembapan</th>
                  <th>Gas MQ-2 (estimasi LPG)</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {[...data].reverse().slice(0, 8).map((d, i) => (
                  <tr key={i}>
                    <td className="font-mono text-xs text-slate-600">{d.time}</td>
                    <td className="font-mono font-semibold text-slate-900">{d.temperature.toFixed(1)} °C</td>
                    <td className="font-mono font-semibold text-slate-900">{d.humidity.toFixed(0)} %</td>
                    <td
                      className="font-mono font-bold"
                      style={{
                        color:
                          d.gas_ppm >= activeConfig.gas_critical_ppm
                            ? "#DC2626"
                            : d.gas_ppm >= activeConfig.gas_warning_ppm
                              ? "#D97706"
                              : "#0F172A",
                      }}
                    >
                      {d.gas_ppm.toLocaleString()} PPM
                    </td>
                    <td><StatusBadge status={d.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </MotionSection>
      )}
    </div>
  );
}
