"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle, Eye, Loader2, X, ShieldAlert } from "lucide-react";
import ReactMarkdown from "react-markdown";
import StatusBadge from "@/components/StatusBadge";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

interface Incident {
  _id: string;
  timestamp: string;
  device_id: string;
  location: string;
  severity: string;
  peak_gas_ppm: number;
  temperature: number;
  humidity: number;
  ai_action_plan: string;
  resolved: boolean;
  resolved_at?: string;
}

export default function AlertsPage() {
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Incident | null>(null);
  const [selectedTelemetry, setSelectedTelemetry] = useState<any[] | null>(null);
  const [telemetryLoading, setTelemetryLoading] = useState(false);
  const [resolving, setResolving] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "unresolved" | "resolved">("all");

  const fetchIncidents = async () => {
    setLoading(true);
    try {
      const q = filter === "all" ? "" : filter === "unresolved" ? "?resolved=false" : "?resolved=true";
      const res = await fetch(`${API_URL}/api/incidents${q}`);
      const data = await res.json();
      setIncidents(data.data || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchIncidents(); }, [filter]);

  // Fetch telemetry around a selected incident (±10 minutes)
  useEffect(() => {
    if (!selected) {
      setSelectedTelemetry(null);
      return;
    }

    (async () => {
      setTelemetryLoading(true);
      try {
        const ts = new Date(selected.timestamp);
        const from = new Date(ts.getTime() - 10 * 60 * 1000).toISOString();
        const to = new Date(ts.getTime() + 2 * 60 * 1000).toISOString();
        const res = await fetch(`${API_URL}/api/telemetry?device_id=${encodeURIComponent(selected.device_id)}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&limit=200`);
        const j = await res.json();
        setSelectedTelemetry(j.data || []);
      } catch (e) {
        setSelectedTelemetry([]);
      } finally {
        setTelemetryLoading(false);
      }
    })();
  }, [selected]);

  const handleResolve = async (id: string) => {
    setResolving(id);
    try {
      await fetch(`${API_URL}/api/incidents/${id}/resolve`, { method: "PATCH" });
      await fetchIncidents();
      if (selected?._id === id) {
        setSelected((prev) => prev ? { ...prev, resolved: true } : null);
      }
    } finally {
      setResolving(null);
    }
  };

  const formatDate = (ts: string) =>
    new Date(ts).toLocaleString("id-ID", {
      day: "2-digit", month: "short", year: "numeric",
      hour: "2-digit", minute: "2-digit",
    });

  return (
    <div className="space-y-5 bg-slate-100 p-3 md:p-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 md:p-6 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="text-2xl font-semibold text-slate-800 tracking-tight">Riwayat Peringatan dan Insiden K3</h1>
          <p className="text-sm text-slate-500 mt-1.5 flex items-center gap-2">
            <ShieldAlert size={14} className="text-slate-500" />
            Catatan kejadian berbahaya dan langkah penanganan yang disarankan sistem
          </p>
        </div>

        {/* Filter Tabs */}
        <div className="flex gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200">
          {(["all", "unresolved", "resolved"] as const).map((f) => (
            <button
              key={f}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${filter === f
                  ? "bg-white text-slate-800 shadow-sm border border-slate-200"
                  : "text-slate-600 hover:text-slate-800"
                }`}
              onClick={() => setFilter(f)}
            >
              {f === "all" ? "Semua" : f === "unresolved" ? "Masih aktif" : "Sudah selesai"}
            </button>
          ))}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          { label: "Total kejadian", value: incidents.length, color: "#0F172A", bg: "#E2E8F0", state: incidents.length > 0 ? "Terpantau" : "Belum ada data" },
          { label: "Masih aktif", value: incidents.filter(i => !i.resolved).length, color: "#991B1B", bg: "#FEE2E2", state: incidents.filter(i => !i.resolved).length > 0 ? "Terpantau" : "Belum ada data" },
          { label: "Sudah ditutup", value: incidents.filter(i => i.resolved).length, color: "#166534", bg: "#DCFCE7", state: incidents.filter(i => i.resolved).length > 0 ? "Terpantau" : "Belum ada data" },
        ].map(({ label, value, color, bg, state }) => (
          <div key={label} className="bg-white/80 border border-slate-200 rounded-xl p-4 flex items-center gap-4 min-h-[92px]">
            <div className="w-12 h-12 rounded-lg flex items-center justify-center text-2xl font-bold" style={{ backgroundColor: bg, color }}>
              {value}
            </div>
            <div className="flex flex-col justify-center">
              <div className="text-base font-bold text-slate-800 leading-tight">{label}</div>
              <div className="text-base font-bold mt-0.5" style={{ color }}>{state}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Incident Data Table */}
      <div className="bg-white p-4 md:p-5 rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center h-48">
            <Loader2 className="animate-spin text-sky-600" />
          </div>
        ) : incidents.length === 0 ? (
          <div className="text-center py-16 text-slate-400">
            <AlertTriangle size={36} className="mx-auto mb-2 opacity-30 text-slate-400" />
            <p className="font-semibold text-slate-600">Belum ada kejadian yang tercatat saat ini.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="custom-table">
              <thead>
                <tr>
                  <th>Waktu</th>
                  <th>ID perangkat</th>
                  <th>Gas metana</th>
                  <th>Suhu udara</th>
                  <th>Level</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {incidents.map((inc) => (
                  <tr key={inc._id} className={inc.resolved ? "opacity-60 bg-slate-50/50" : ""}>
                    <td className="font-mono text-xs font-bold text-slate-700">{formatDate(inc.timestamp)} WIB</td>
                    <td className="font-mono text-xs font-bold text-slate-900">{inc.device_id}</td>
                    <td className="font-mono font-extrabold text-red-600">
                      {inc.peak_gas_ppm.toLocaleString()} PPM
                    </td>
                    <td className="font-mono font-bold text-slate-900">{inc.temperature?.toFixed(1)} °C</td>
                    <td><StatusBadge status={inc.severity} /></td>
                    <td>
                      {inc.resolved ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600">
                          <CheckCircle size={13} /> Selesai
                        </span>
                        ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-600">
                          <span className="w-1.5 h-1.5 rounded-sm bg-rose-500" /> Perlu ditangani
                        </span>
                      )}
                    </td>
                    <td>
                      <div className="flex gap-2">
                        <button
                          className="btn-secondary-white py-1.5 px-3 text-xs"
                          onClick={() => setSelected(inc)}
                        >
                          <Eye size={13} /> Lihat detail
                        </button>
                        {!inc.resolved && (
                          <button
                            className="btn-primary-blue py-1.5 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 shadow-none"
                            onClick={() => handleResolve(inc._id)}
                            disabled={resolving === inc._id}
                          >
                            {resolving === inc._id ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle size={13} />}
                            Tutup insiden
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Action Plan Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
          onClick={(e) => e.target === e.currentTarget && setSelected(null)}
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[85vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
                  Langkah Penanganan Darurat
                </h2>
                <p className="text-xs font-semibold text-slate-500 mt-1">
                  {selected.device_id} · {formatDate(selected.timestamp)} WIB
                </p>
              </div>
              <button
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
                onClick={() => setSelected(null)}
              >
                <X size={18} />
              </button>
            </div>

            {/* Metrics Highlights */}
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 bg-slate-100 rounded-lg border border-slate-200 text-center">
                <div className="text-[11px] font-medium text-slate-600">Gas metana</div>
                <div className="text-lg font-mono font-semibold text-slate-800">{selected.peak_gas_ppm} PPM</div>
              </div>
              <div className="p-3 bg-slate-100 rounded-lg border border-slate-200 text-center">
                <div className="text-[11px] font-medium text-slate-600">Suhu</div>
                <div className="text-lg font-mono font-semibold text-slate-800">{selected.temperature?.toFixed(1)} °C</div>
              </div>
              <div className="p-3 bg-slate-100 rounded-lg border border-slate-200 text-center">
                <div className="text-[11px] font-medium text-slate-600">Kelembapan</div>
                <div className="text-lg font-mono font-semibold text-slate-800">{selected.humidity?.toFixed(0)} %</div>
              </div>
            </div>

            {/* Markdown Plan Content */}
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-slate-800">
              <div className="text-[11px] font-semibold text-slate-600 uppercase tracking-[0.12em] mb-2 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-slate-500" />
                Langkah penanganan yang disarankan
              </div>
              <div className="markdown-light text-sm">
                {selected.ai_action_plan ? (
                  <ReactMarkdown>{selected.ai_action_plan}</ReactMarkdown>
                ) : (
                  <p className="text-slate-400">Rencana tindakan tidak tersedia.</p>
                )}
              </div>
            </div>

              {/* Action utilities */}
              <div className="flex items-center justify-between gap-3">
                <div className="flex gap-2">
                  <button
                    className="btn-secondary-white py-1 px-3 text-xs"
                    onClick={() => navigator.clipboard?.writeText(selected.ai_action_plan || "")}
                  >
                    Salin langkah
                  </button>
                  <button
                    className="btn-secondary-white py-1 px-3 text-xs"
                    onClick={() => {
                      const url = `/ai-assistant?device=${encodeURIComponent(selected.device_id)}&ts=${encodeURIComponent(selected.timestamp)}`;
                      window.open(url, "_blank");
                    }}
                  >
                    Tanya asisten
                  </button>
                </div>
                <div className="text-xs text-slate-500">Riwayat sensor sekitar kejadian</div>
              </div>

              {/* Telemetry list / table */}
              <div className="mt-3">
                {telemetryLoading ? (
                  <div className="text-sm text-slate-400">Memuat data telemetry...</div>
                ) : selectedTelemetry && selectedTelemetry.length > 0 ? (
                  <div className="overflow-x-auto bg-white rounded-lg border border-slate-100 p-2">
                    <div className="flex items-center justify-end mb-2">
                      <button
                        className="btn-secondary-white py-1 px-2 text-xs"
                        onClick={() => {
                          const rows = selectedTelemetry.map((r: any) => ({
                            ts: r.timestamp,
                            temperature: r.metrics?.temperature ?? "",
                            humidity: r.metrics?.humidity ?? "",
                            gas_ppm: r.metrics?.gas_ppm ?? "",
                          }));
                          const csv = [Object.keys(rows[0]).join(",")].concat(rows.map((row: any) => Object.values(row).join(","))).join("\n");
                          const blob = new Blob([csv], { type: "text/csv" });
                          const a = document.createElement("a");
                          a.href = URL.createObjectURL(blob);
                          a.download = `${selected.device_id}_telemetry_${selected._id}.csv`;
                          a.click();
                        }}
                      >
                        Unduh CSV
                      </button>
                    </div>
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-left text-slate-500">
                          <th className="pr-4">Timestamp</th>
                          <th className="pr-4">Temp (°C)</th>
                          <th className="pr-4">Humidity (%)</th>
                          <th className="pr-4">Gas (PPM)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedTelemetry.map((row: any) => (
                          <tr key={row.timestamp} className="border-t border-slate-100">
                            <td className="py-1 font-mono">{new Date(row.timestamp).toLocaleString()}</td>
                            <td className="py-1">{row.metrics?.temperature ?? "-"}</td>
                            <td className="py-1">{row.metrics?.humidity ?? "-"}</td>
                            <td className="py-1">{row.metrics?.gas_ppm ?? "-"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="text-sm text-slate-400">Tidak ada data telemetry di rentang waktu ini.</div>
                )}
              </div>

            {!selected.resolved && (
              <div className="flex justify-end pt-2 border-t border-slate-100">
                <button
                  className="btn-primary-blue bg-emerald-600 hover:bg-emerald-700"
                  onClick={() => { handleResolve(selected._id); setSelected(null); }}
                >
                  <CheckCircle size={15} /> Tutup insiden
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
