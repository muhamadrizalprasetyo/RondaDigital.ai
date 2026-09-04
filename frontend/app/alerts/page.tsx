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
  const [loading, setLoading]     = useState(true);
  const [selected, setSelected]   = useState<Incident | null>(null);
  const [resolving, setResolving] = useState<string | null>(null);
  const [filter, setFilter]       = useState<"all" | "unresolved" | "resolved">("all");

  const fetchIncidents = async () => {
    setLoading(true);
    try {
      const q = filter === "all" ? "" : filter === "unresolved" ? "?resolved=false" : "?resolved=true";
      const res  = await fetch(`${API_URL}/api/incidents${q}`);
      const data = await res.json();
      setIncidents(data.data || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchIncidents(); }, [filter]);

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
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Riwayat Peringatan &amp; Insiden K3</h1>
          <p className="text-xs font-semibold text-slate-500 mt-1 flex items-center gap-2">
            <ShieldAlert size={14} className="text-rose-600" />
            Catatan insiden bahaya dan Rencana Tindakan Darurat otomatis oleh Gemini AI
          </p>
        </div>

        {/* Filter Tabs */}
        <div className="flex gap-1 bg-slate-100 p-1.5 rounded-xl border border-slate-200">
          {(["all", "unresolved", "resolved"] as const).map((f) => (
            <button
              key={f}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                filter === f
                  ? "bg-white text-sky-700 shadow-2xs border border-slate-200"
                  : "text-slate-600 hover:text-slate-900"
              }`}
              onClick={() => setFilter(f)}
            >
              {f === "all" ? "Semua Log" : f === "unresolved" ? "Insiden Aktif" : "Selesai"}
            </button>
          ))}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {[
          { label: "Total Insiden Terpindai", value: incidents.length, color: "#0284C7", bg: "#E0F2FE" },
          { label: "Insiden Aktif (Perlu Tindakan)", value: incidents.filter(i => !i.resolved).length, color: "#DC2626", bg: "#FEF2F2" },
          { label: "Insiden Terpenuhi / Selesai", value: incidents.filter(i => i.resolved).length, color: "#059669", bg: "#ECFDF5" },
        ].map(({ label, value, color, bg }) => (
          <div key={label} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl flex items-center justify-center font-extrabold text-xl" style={{ backgroundColor: bg, color }}>
              {value}
            </div>
            <div>
              <div className="text-xs font-extrabold text-slate-400 uppercase tracking-wider">{label}</div>
              <div className="text-lg font-extrabold text-slate-900">{value} Insiden</div>
            </div>
          </div>
        ))}
      </div>

      {/* Incident Data Table */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center h-48">
            <Loader2 className="animate-spin text-sky-600" />
          </div>
        ) : incidents.length === 0 ? (
          <div className="text-center py-16 text-slate-400">
            <AlertTriangle size={36} className="mx-auto mb-2 opacity-30 text-slate-400" />
            <p className="font-semibold text-slate-600">Tidak ada riwayat insiden bahaya saat ini.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="custom-table">
              <thead>
                <tr>
                  <th>Waktu Insiden</th>
                  <th>ID Perangkat</th>
                  <th>Puncak Gas Metana</th>
                  <th>Suhu Udara</th>
                  <th>Tingkat Keparahan</th>
                  <th>Status Penyelesaian</th>
                  <th>Tindakan Operator</th>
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
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-ping" /> Perlu Resolusi
                        </span>
                      )}
                    </td>
                    <td>
                      <div className="flex gap-2">
                        <button
                          className="btn-secondary-white py-1.5 px-3 text-xs"
                          onClick={() => setSelected(inc)}
                        >
                          <Eye size={13} /> Rencana Tindakan
                        </button>
                        {!inc.resolved && (
                          <button
                            className="btn-primary-blue py-1.5 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 shadow-none"
                            onClick={() => handleResolve(inc._id)}
                            disabled={resolving === inc._id}
                          >
                            {resolving === inc._id ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle size={13} />}
                            Selesaikan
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
                  Rencana Tindakan Darurat K3
                </h2>
                <p className="text-xs font-semibold text-slate-500 mt-1">
                  Perangkat: {selected.device_id} · {formatDate(selected.timestamp)} WIB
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
              <div className="p-3 bg-red-50 rounded-xl border border-red-100 text-center">
                <div className="text-xs font-bold text-red-600 uppercase">Puncak Metana</div>
                <div className="text-lg font-mono font-extrabold text-red-700">{selected.peak_gas_ppm} PPM</div>
              </div>
              <div className="p-3 bg-rose-50 rounded-xl border border-rose-100 text-center">
                <div className="text-xs font-bold text-rose-600 uppercase">Suhu Ruangan</div>
                <div className="text-lg font-mono font-extrabold text-rose-700">{selected.temperature?.toFixed(1)} °C</div>
              </div>
              <div className="p-3 bg-sky-50 rounded-xl border border-sky-100 text-center">
                <div className="text-xs font-bold text-sky-600 uppercase">Kelembapan</div>
                <div className="text-lg font-mono font-extrabold text-sky-700">{selected.humidity?.toFixed(0)} %</div>
              </div>
            </div>

            {/* Markdown Plan Content */}
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-slate-800">
              <div className="text-xs font-extrabold text-sky-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-sky-600" />
                Instruksi Penanganan Darurat oleh Gemini AI
              </div>
              <div className="markdown-light text-sm">
                {selected.ai_action_plan ? (
                  <ReactMarkdown>{selected.ai_action_plan}</ReactMarkdown>
                ) : (
                  <p className="text-slate-400">Rencana tindakan tidak tersedia.</p>
                )}
              </div>
            </div>

            {!selected.resolved && (
              <div className="flex justify-end pt-2 border-t border-slate-100">
                <button
                  className="btn-primary-blue bg-emerald-600 hover:bg-emerald-700"
                  onClick={() => { handleResolve(selected._id); setSelected(null); }}
                >
                  <CheckCircle size={15} /> Tandai Insiden Selesai
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
