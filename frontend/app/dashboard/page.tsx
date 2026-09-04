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
  const [data, setData]           = useState<TelemetryPoint[]>([]);
  const [latest, setLatest]       = useState<TelemetryPoint | null>(null);
  const [connected, setConnected] = useState(false);
  const [lastUpdate, setLastUpdate] = useState<string>("");
  const eventSourceRef            = useRef<EventSource | null>(null);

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
          ts:          msg.ts,
          temperature: msg.temperature ?? 0,
          humidity:    msg.humidity ?? 0,
          gas_ppm:     msg.gas_ppm ?? 0,
          status:      msg.status ?? "NORMAL",
          time:        new Date(msg.ts).toLocaleTimeString("id-ID", {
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
      } catch {/* ignore */}
    };

    es.onerror = () => {
      setConnected(false);
      es.close();
      setTimeout(connectSSE, 5000);
    };
  }, []);

  useEffect(() => {
    fetch(`${API_URL}/api/telemetry?limit=60`)
      .then((r) => r.json())
      .then((res) => {
        if (res.data?.length) {
          const points: TelemetryPoint[] = res.data.map((d: any) => ({
            ts:          d.timestamp,
            temperature: d.metrics?.temperature ?? 0,
            humidity:    d.metrics?.humidity ?? 0,
            gas_ppm:     d.metrics?.gas_ppm ?? 0,
            status:      d.status ?? "NORMAL",
            time:        new Date(d.timestamp).toLocaleTimeString("id-ID", {
              hour: "2-digit", minute: "2-digit",
            }),
          }));
          setData(points);
          setLatest(points[points.length - 1]);
        }
      })
      .catch(() => {});

    connectSSE();
    return () => eventSourceRef.current?.close();
  }, [connectSSE]);

  const temp     = latest?.temperature ?? 0;
  const humidity = latest?.humidity ?? 0;
  const gas      = latest?.gas_ppm ?? 0;
  const status   = latest?.status ?? "NORMAL";

  return (
    <div className="space-y-5">
      {/* Top Banner / Status Overview */}
      <div className="bg-white px-6 py-5 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">Pemantauan Telemetri Real-Time</h1>
          <p className="text-xs font-medium text-slate-500 mt-0.5">Node ESP32-S3 · Zone 1 - Kilang Utama · Sensor DHT11 &amp; MQ-4</p>
        </div>
        <div className="flex items-center gap-3">
          <StatusBadge status={status} pulse={true} size="md" />
          <span className="text-xs font-medium text-slate-500 flex items-center gap-2 border-l border-slate-200/80 pl-3.5">
            <span className="relative flex items-center justify-center">
              <span className={`w-2 h-2 rounded-full ${connected ? "bg-emerald-500" : "bg-rose-500"}`} />
              {connected && <span className="absolute w-2 h-2 rounded-full bg-emerald-400 opacity-75 animate-ping" />}
            </span>
            {connected ? "SSE Terhubung" : "Terputus"}
          </span>
          {lastUpdate && (
            <span className="text-xs font-mono text-slate-400 flex items-center gap-1">
              <RefreshCw size={11} className="text-slate-400" />
              {lastUpdate}
            </span>
          )}
        </div>
      </div>

      {/* Metric Cards - Clean Data Focus */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs hover:shadow-xs transition-all">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Suhu Udara</span>
            <Thermometer size={16} className="text-rose-500/80" />
          </div>
          <div className="text-2xl font-extrabold font-mono text-slate-900 mt-2">
            {temp.toFixed(1)} <span className="text-xs font-normal text-slate-500">°C</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1 font-medium">
            Batas Waspada: 35.0 °C
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs hover:shadow-xs transition-all">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Kelembapan Udara</span>
            <Droplets size={16} className="text-sky-500/80" />
          </div>
          <div className="text-2xl font-extrabold font-mono text-slate-900 mt-2">
            {humidity.toFixed(0)} <span className="text-xs font-normal text-slate-500">%</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1 font-medium">
            Kelembapan Relatif Area
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs hover:shadow-xs transition-all">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Gas Metana (MQ-4)</span>
            <Wind size={16} className={gas >= 2500 ? "text-rose-500" : gas >= 1500 ? "text-amber-500" : "text-sky-500"} />
          </div>
          <div className="text-2xl font-extrabold font-mono text-slate-900 mt-2">
            {gas.toLocaleString()} <span className="text-xs font-normal text-slate-500">PPM</span>
          </div>
          <div className="text-[11px] mt-1 font-medium" style={{ color: gas >= 2500 ? "#be123c" : gas >= 1500 ? "#b45309" : "#64748b" }}>
            {gas >= 2500 ? "Melebihi Batas Bahaya (2500 PPM)" : gas >= 1500 ? "Waspada (1500 PPM)" : "Konsentrasi Normal"}
          </div>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Trend Chart */}
        <div className="bg-white p-4 rounded-lg border border-slate-200 lg:col-span-2 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3 border-b border-slate-100 pb-2.5">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Grafik Tren Telemetri</h2>
              <p className="text-[11px] text-slate-500">Riwayat 60 sampel terakhir</p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-semibold">
              <span className="text-rose-600">● Suhu (°C)</span>
              <span className="text-sky-600">● Kelembapan (%)</span>
              <span className="text-sky-800">■ Metana (PPM)</span>
            </div>
          </div>
          <div className="w-full h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data} margin={{ top: 5, right: 5, left: -15, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                <XAxis dataKey="time" tick={{ fontSize: 10, fill: "#64748B" }} stroke="#E2E8F0" />
                <YAxis yAxisId="left" domain={[0, 60]} tick={{ fontSize: 10, fill: "#64748B" }} stroke="#E2E8F0" />
                <YAxis yAxisId="right" domain={[0, 5000]} orientation="right" tick={{ fontSize: 10, fill: "#64748B" }} stroke="#E2E8F0" />
                <Tooltip content={<CustomTooltip />} />
                <ReferenceLine yAxisId="right" y={2500} stroke="#EF4444" strokeDasharray="3 3" label={{ value: '2500 PPM', fill: '#EF4444', fontSize: 10 }} />
                <ReferenceLine yAxisId="right" y={1500} stroke="#F59E0B" strokeDasharray="3 3" label={{ value: '1500 PPM', fill: '#F59E0B', fontSize: 10 }} />
                <Bar yAxisId="right" dataKey="gas_ppm" name="Gas Metana" fill="#CBD5E1" radius={[2, 2, 0, 0]} barSize={10} />
                <Line yAxisId="left" type="monotone" dataKey="temperature" name="Suhu Udara" stroke="#E11D48" strokeWidth={2} dot={false} />
                <Line yAxisId="left" type="monotone" dataKey="humidity" name="Kelembapan" stroke="#0284C7" strokeWidth={1.5} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Gauge Card */}
        <div className="bg-white p-4 rounded-lg border border-slate-200 flex flex-col items-center justify-between">
          <div className="w-full border-b border-slate-100 pb-2 mb-1 text-center">
            <h2 className="text-sm font-bold text-slate-900">Indikator Metana</h2>
            <p className="text-[11px] text-slate-500">Nilai Seketika MQ-4</p>
          </div>
          <GaugeMeter
            value={gas}
            min={0}
            max={5000}
            warningThreshold={1500}
            criticalThreshold={2500}
            unit="PPM"
            label="Metana (PPM)"
            size={180}
          />
          <div className="w-full bg-slate-50 p-2.5 rounded-md border border-slate-200 text-xs font-mono space-y-1">
            <div className="flex justify-between text-slate-600">
              <span>Waspada:</span>
              <span className="text-amber-600 font-bold">1,500 PPM</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Bahaya:</span>
              <span className="text-red-600 font-bold">2,500 PPM</span>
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
