"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import {
  ComposedChart, Line, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, ReferenceLine,
} from "recharts";
import { Thermometer, Droplets, Wind, RefreshCw, Download } from "lucide-react";
import GaugeMeter from "@/components/GaugeMeter";
import StatusBadge from "@/components/StatusBadge";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const MAX_CHART_POINTS = 60;

interface TelemetryPoint {
  ts: string;
  temperature: number;
  humidity: number;
  gas_ppm: number;
  status: string;
  time?: string;
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-slate-900 text-white p-2.5 rounded-md text-xs font-mono shadow-md min-w-[150px]">
      <div className="text-slate-400 mb-1 text-[11px]">{label}</div>
      {payload.map((p: any) => (
        <div key={p.dataKey} className="flex justify-between gap-3 py-0.5">
          <span style={{ color: p.color }}>{p.name}:</span>
          <span className="font-bold">
            {p.value?.toFixed?.(1) ?? p.value}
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
  const [activeConfig, setActiveConfig] = useState({
    gas_warning_ppm: 1500,
    gas_critical_ppm: 2500,
    temp_warning_c: 35,
    temp_critical_c: 40,
  });
  const eventSourceRef = useRef<EventSource | null>(null);

  const connectSSE = useCallback(() => {
    if (eventSourceRef.current) eventSourceRef.current.close();

    const es = new EventSource(`${API_URL}/api/stream`);
    eventSourceRef.current = es;

    es.onopen = () => setConnected(true);

    es.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data);
        if (msg.type !== "telemetry") return;

        const point: TelemetryPoint = {
          ts: msg.ts,
          temperature: msg.temperature ?? 0,
          humidity: msg.humidity ?? 0,
          gas_ppm: msg.gas_ppm ?? 0,
          status: msg.status ?? "NORMAL",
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
      } catch {/* ignore */ }
    };

    es.onerror = () => {
      setConnected(false);
      es.close();
      setTimeout(connectSSE, 5000);
    };
  }, []);

  useEffect(() => {
    // Fetch active threshold config
    fetch(`${API_URL}/api/config/current`)
      .then((r) => r.json())
      .then((c) => {
        if (c.gas_warning_ppm) {
          setActiveConfig({
            gas_warning_ppm: c.gas_warning_ppm,
            gas_critical_ppm: c.gas_critical_ppm,
            temp_warning_c: c.temp_warning_c,
            temp_critical_c: c.temp_critical_c,
          });
        }
      })
      .catch(() => {});

    fetch(`${API_URL}/api/telemetry?limit=60`)
      .then((r) => r.json())
      .then((res) => {
        if (res.data?.length) {
          const points: TelemetryPoint[] = res.data.map((d: any) => ({
            ts: d.timestamp,
            temperature: d.metrics?.temperature ?? 0,
            humidity: d.metrics?.humidity ?? 0,
            gas_ppm: d.metrics?.gas_ppm ?? 0,
            status: d.status ?? "NORMAL",
            time: new Date(d.timestamp).toLocaleTimeString("id-ID", {
              hour: "2-digit", minute: "2-digit",
            }),
          }));
          setData(points);
          setLatest(points[points.length - 1]);
        }
      })
      .catch(() => { });

    connectSSE();
    return () => eventSourceRef.current?.close();
  }, [connectSSE]);

  const temp = latest?.temperature ?? 0;
  const humidity = latest?.humidity ?? 0;
  const gas = latest?.gas_ppm ?? 0;
  const status = latest?.status ?? "NORMAL";

  return (
    <div className="space-y-5">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Monitoring live</p>
          <h1 className="section-title">Pemantauan Telemetri Real-Time</h1>
        </div>

        <div className="status-row">
          <StatusBadge status={status} pulse={true} size="md" />
          <span className="inline-status">
            <span className={`status-dot ${connected ? "online" : "offline"}`} />
            {connected ? "SSE Terhubung" : "Terputus"}
          </span>
          {lastUpdate && (
            <span className="timestamp-pill">
              <RefreshCw size={11} />
              {lastUpdate}
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="metric-card">
          <div className="metric-meta">
            <span>Suhu Udara</span>
            <Thermometer size={16} className="metric-icon rose" />
          </div>
          <div className="metric-value">
            {temp.toFixed(1)} <span>°C</span>
          </div>
        </div>

        <div className="metric-card">
          <div className="metric-meta">
            <span>Kelembapan</span>
            <Droplets size={16} className="metric-icon sky" />
          </div>
          <div className="metric-value">
            {humidity.toFixed(0)} <span>%</span>
          </div>
        </div>

        <div className="metric-card">
          <div className="metric-meta">
            <span>Gas Metana</span>
            <Wind size={16} className={gas >= activeConfig.gas_critical_ppm ? "metric-icon rose" : gas >= activeConfig.gas_warning_ppm ? "metric-icon amber" : "metric-icon sky"} />
          </div>
          <div className="metric-value">
            {gas.toLocaleString()} <span>PPM</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="panel chart-panel lg:col-span-2">
          <div className="panel-head">
            <div>
              <h2>Grafik Tren Telemetri</h2>
              <p>Riwayat 60 sampel terakhir</p>
            </div>
            <div className="legend-row">
              <span className="legend-item rose">Suhu</span>
              <span className="legend-item sky">Kelembapan</span>
              <span className="legend-item slate">Metana</span>
            </div>
          </div>
          <div className="chart-wrap">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data} margin={{ top: 5, right: 5, left: -15, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="time" tick={{ fontSize: 10, fill: "#64748B" }} stroke="#E2E8F0" />
                <YAxis yAxisId="left" domain={[0, 60]} tick={{ fontSize: 10, fill: "#64748B" }} stroke="#E2E8F0" />
                <YAxis yAxisId="right" domain={[0, 5000]} orientation="right" tick={{ fontSize: 10, fill: "#64748B" }} stroke="#E2E8F0" />
                <Tooltip content={<CustomTooltip />} />
                <ReferenceLine yAxisId="right" y={activeConfig.gas_critical_ppm} stroke="#EF4444" strokeDasharray="3 3" label={{ value: `${activeConfig.gas_critical_ppm} PPM`, fill: '#EF4444', fontSize: 10 }} />
                <ReferenceLine yAxisId="right" y={activeConfig.gas_warning_ppm} stroke="#F59E0B" strokeDasharray="3 3" label={{ value: `${activeConfig.gas_warning_ppm} PPM`, fill: '#F59E0B', fontSize: 10 }} />
                <Bar yAxisId="right" dataKey="gas_ppm" name="Gas Metana" fill="#DDE7F2" radius={[3, 3, 0, 0]} barSize={9} />
                <Line yAxisId="left" type="monotone" dataKey="temperature" name="Suhu Udara" stroke="#E11D48" strokeWidth={2} dot={false} />
                <Line yAxisId="left" type="monotone" dataKey="humidity" name="Kelembapan" stroke="#0EA5E9" strokeWidth={1.6} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel gauge-panel">
          <div className="panel-head centered">
            <h2>Indikator Metana</h2>
          </div>
          <GaugeMeter
            value={gas}
            min={0}
            max={Math.max(5000, activeConfig.gas_critical_ppm + 500)}
            warningThreshold={activeConfig.gas_warning_ppm}
            criticalThreshold={activeConfig.gas_critical_ppm}
            unit="PPM"
            label="Metana (PPM)"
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
      </div>


      {/* Data Table */}
      {data.length > 0 && (
        <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
          <div className="p-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50/50">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">Tabel Pembacaan Terbaru</h2>
            <button className="text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 bg-white px-2.5 py-1 rounded flex items-center gap-1">
              <Download size={13} /> Unduh CSV
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase text-[11px]">
                  <th className="p-3">Waktu (WIB)</th>
                  <th className="p-3">Suhu</th>
                  <th className="p-3">Kelembapan</th>
                  <th className="p-3">Gas Metana</th>
                  <th className="p-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono">
                {[...data].reverse().slice(0, 8).map((d, i) => (
                  <tr key={i} className="hover:bg-slate-50/80">
                    <td className="p-3 text-slate-600">{d.time}</td>
                    <td className="p-3 text-slate-900 font-semibold">{d.temperature.toFixed(1)} °C</td>
                    <td className="p-3 text-slate-900 font-semibold">{d.humidity.toFixed(0)} %</td>
                    <td className="p-3 font-bold" style={{ color: d.gas_ppm >= 2500 ? "#DC2626" : d.gas_ppm >= 1500 ? "#D97706" : "#0F172A" }}>
                      {d.gas_ppm.toLocaleString()} PPM
                    </td>
                    <td className="p-3 font-sans"><StatusBadge status={d.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
