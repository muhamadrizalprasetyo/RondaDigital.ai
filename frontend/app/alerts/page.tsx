"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, CheckCircle, Eye, Loader2, X } from "lucide-react";
import ReactMarkdown from "react-markdown";
import StatusBadge from "@/components/StatusBadge";
import ExportMenu from "@/components/ExportMenu";
import { MotionCard, MotionSection } from "@/components/MotionPrimitives";
import { apiFetch } from "@/lib/api";

interface Incident {
  _id: string;
  timestamp: string;
  device_id: string;
  location: string;
  severity: string;
  peak_gas_ppm: number;
  trigger_reason?: string;
  temperature: number;
  humidity: number;
  ai_action_plan: string;
  resolved: boolean;
  resolved_at?: string;
}

interface TelemetryEntry {
  timestamp: string;
  metrics?: {
    temperature?: number;
    humidity?: number;
    gas_ppm?: number;
  };
}

export default function AlertsPage() {
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loadedRequestKey, setLoadedRequestKey] = useState("");
  const [selected, setSelected] = useState<Incident | null>(null);
  const [telemetryResult, setTelemetryResult] = useState<{
    incidentId: string;
    data: TelemetryEntry[];
  } | null>(null);
  const [resolving, setResolving] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [filter, setFilter] = useState<"all" | "unresolved" | "resolved">("all");
  const [refreshKey, setRefreshKey] = useState(0);
  const [error, setError] = useState("");

  const requestKey = `${refreshKey}`;
  const loading = loadedRequestKey !== requestKey;
  const selectedTelemetry =
    selected && telemetryResult?.incidentId === selected._id ? telemetryResult.data : null;
  const telemetryLoading = Boolean(selected && !selectedTelemetry);

  useEffect(() => {
    let active = true;
    apiFetch<{ data: Incident[] }>("/api/incidents?limit=200")
      .then((data) => {
        if (!active) return;
        setIncidents(data.data || []);
        setError("");
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Insiden gagal dimuat.");
        setIncidents([]);
      })
      .finally(() => {
        if (active) setLoadedRequestKey(requestKey);
      });

    return () => {
      active = false;
    };
  }, [requestKey]);

  const filteredIncidents = incidents.filter((inc) => {
    if (filter === "unresolved") return !inc.resolved;
    if (filter === "resolved") return inc.resolved;
    return true;
  });

  // Fetch telemetry around a selected incident (±10 minutes)
  useEffect(() => {
    if (!selected) return;

    let active = true;
    const ts = new Date(selected.timestamp);
    const from = new Date(ts.getTime() - 10 * 60 * 1000).toISOString();
    const to = new Date(ts.getTime() + 2 * 60 * 1000).toISOString();
    const query = `/api/telemetry?device_id=${encodeURIComponent(selected.device_id)}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&limit=200`;

    apiFetch<{ data: TelemetryEntry[] }>(query)
      .then((response) => {
        if (active) setTelemetryResult({ incidentId: selected._id, data: response.data || [] });
      })
      .catch(() => {
        if (active) setTelemetryResult({ incidentId: selected._id, data: [] });
      });

    return () => {
      active = false;
    };
  }, [selected]);

  const handleResolve = async (id: string) => {
    setResolving(id);
    try {
      await apiFetch(`/api/incidents/${id}/resolve`, { method: "PATCH" });
      if (selected?._id === id) {
        setSelected((prev) => prev ? { ...prev, resolved: true } : null);
      }
      setRefreshKey((current) => current + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Insiden gagal diperbarui.");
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
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ExportMenu
          disabled={!filteredIncidents.length}
          label="Unduh Log (Excel / PDF)"
          getOptions={() => ({
            filenameBase: `log_insiden_${filter}_${new Date().toISOString().slice(0, 10)}`,
            sheetName: "Log Insiden",
            title: "Laporan Log Insiden RondaDigital.ai",
            subtitle: `Filter: ${filter === "all" ? "Semua" : filter === "unresolved" ? "Masih aktif" : "Sudah selesai"} (${filteredIncidents.length} kejadian)`,
            headers: ["Waktu (WIB)", "ID Perangkat", "Lokasi", "Gas MQ-2 (PPM)", "Suhu (°C)", "Kelembapan (%)", "Level", "Status"],
            rows: filteredIncidents.map((inc) => [
              formatDate(inc.timestamp),
              inc.device_id,
              inc.location || "-",
              inc.peak_gas_ppm,
              inc.temperature?.toFixed(1) ?? "-",
              inc.humidity?.toFixed(0) ?? "-",
              inc.severity,
              inc.resolved ? "Selesai" : "Perlu ditangani",
            ]),
          })}
        />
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

      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          { label: "Total kejadian", value: incidents.length, color: "#0F172A" },
          { label: "Masih aktif", value: incidents.filter(i => !i.resolved).length, color: "#991B1B" },
          { label: "Sudah ditutup", value: incidents.filter(i => i.resolved).length, color: "#166534" },
        ].map(({ label, value, color }, index) => (
          <MotionCard key={label} delay={0.03 * index} className="flex items-center gap-4 min-h-[88px] border-b border-slate-200 py-4">
            <div className="text-3xl font-extrabold" style={{ color }}>
              {value}
            </div>
            <div className="text-sm font-bold text-slate-800 leading-tight">{label}</div>
          </MotionCard>
        ))}
      </div>

      {/* Incident Data Table */}
      <MotionSection delay={0.12} className="panel overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center h-48">
            <Loader2 className="animate-spin text-sky-600" />
          </div>
        ) : filteredIncidents.length === 0 ? (
          <div className="text-center py-16 text-slate-400">
            <AlertTriangle size={36} className="mx-auto mb-2 opacity-30 text-slate-400" />
            <p className="font-semibold text-slate-600">Belum ada kejadian yang tercatat pada filter ini.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="custom-table">
              <thead>
                <tr>
                  <th>Waktu</th>
                  <th>ID perangkat</th>
                  <th>Gas MQ-2 (estimasi LPG)</th>
                  <th>Suhu udara</th>
                  <th>Level</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filteredIncidents.map((inc) => (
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
      </MotionSection>

      {/* Action Plan Modal */}
      <AnimatePresence>
      {selected && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
          onClick={(e) => e.target === e.currentTarget && setSelected(null)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[85vh] overflow-y-auto p-6 space-y-5"
          >
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
                  Langkah Penanganan Darurat
                </h2>
                <p className="text-xs font-semibold text-slate-500 mt-1">
                  {selected.device_id} · {formatDate(selected.timestamp)} WIB
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Pemicu: <span className="font-mono">{selected.trigger_reason || "critical_threshold"}</span>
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
                <div className="text-[11px] font-medium text-slate-600">Gas MQ-2 (estimasi LPG)</div>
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
              <div className="flex items-center gap-3">
                <div className="flex gap-2">
                  <button
                    className="btn-secondary-white py-1 px-3 text-xs"
                    onClick={() => {
                      void navigator.clipboard?.writeText(selected.ai_action_plan || "");
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    }}
                  >
                    {copied ? "Tersalin!" : "Salin langkah"}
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
              </div>

              {/* Telemetry list / table */}
              <div className="mt-3">
                {telemetryLoading ? (
                  <div className="text-sm text-slate-400">Memuat data telemetry...</div>
                ) : selectedTelemetry && selectedTelemetry.length > 0 ? (
                  <div className="overflow-x-auto bg-white rounded-lg border border-slate-100 p-2">
                    <div className="flex items-center justify-end mb-2">
                      <ExportMenu
                        disabled={!selectedTelemetry.length}
                        label="Unduh Telemetri"
                        getOptions={() => ({
                          filenameBase: `${selected.device_id}_telemetry_${selected._id}`,
                          sheetName: "Telemetri Insiden",
                          title: `Telemetri Sekitar Insiden — ${selected.device_id}`,
                          subtitle: `Waktu insiden: ${formatDate(selected.timestamp)} WIB`,
                          headers: ["Waktu (WIB)", "Suhu (°C)", "Kelembapan (%)", "Estimasi LPG (PPM)"],
                          rows: selectedTelemetry.map((r) => [
                            formatDate(r.timestamp),
                            r.metrics?.temperature ?? "",
                            r.metrics?.humidity ?? "",
                            r.metrics?.gas_ppm ?? "",
                          ]),
                        })}
                      />
                    </div>
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-left text-slate-500">
                          <th className="pr-4">Timestamp</th>
                          <th className="pr-4">Temp (°C)</th>
                          <th className="pr-4">Humidity (%)</th>
                          <th className="pr-4">Estimasi LPG (PPM)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedTelemetry.map((row) => (
                          <tr key={row.timestamp} className="border-t border-slate-100">
                            <td className="py-1 font-mono">{formatDate(row.timestamp)} WIB</td>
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
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
}
