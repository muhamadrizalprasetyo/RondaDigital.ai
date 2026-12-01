"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { MotionSection } from "@/components/MotionPrimitives";
import { apiFetch } from "@/lib/api";

type EntityType = "all" | "zone" | "maintenance" | "configuration" | "incident";

interface ActivityEvent {
  _id: string;
  timestamp: string;
  actor: { name: string; email: string };
  action: string;
  entity_type: string;
  entity_id: string;
  details: Record<string, unknown>;
}

const entityLabels: Record<string, string> = {
  zone: "Zona",
  maintenance: "Pemeliharaan",
  configuration: "Konfigurasi",
  incident: "Insiden",
};

const actionLabels: Record<string, string> = {
  create: "Tambah",
  update: "Ubah",
  delete: "Hapus",
  resolve: "Selesaikan",
};

function getDetails(event: ActivityEvent) {
  const detail = event.details || {};
  const title = detail.name || detail.task || detail.device_id;
  if (typeof title === "string") return title;
  if (Array.isArray(detail.fields)) return detail.fields.join(", ");
  return event.entity_id;
}

export default function ActivityPage() {
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [filter, setFilter] = useState<EntityType>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadEvents = useCallback(async () => {
    try {
      const query = filter === "all" ? "" : `?entity_type=${filter}`;
      const result = await apiFetch<{ data: ActivityEvent[] }>(`/api/activity${query}`);
      setError("");
      setEvents(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Log aktivitas gagal dimuat.");
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    let active = true;
    const query = filter === "all" ? "" : `?entity_type=${filter}`;
    apiFetch<{ data: ActivityEvent[] }>(`/api/activity${query}`)
      .then((result) => {
        if (!active) return;
        setEvents(result.data);
        setError("");
      })
      .catch((err: Error) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [filter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap justify-end gap-3">
        <select value={filter} onChange={(event) => {
          setLoading(true);
          setFilter(event.target.value as EntityType);
        }} className="border border-slate-200 bg-white px-3 py-2 text-sm whitespace-nowrap" aria-label="Filter aktivitas">
          <option value="all">Semua aktivitas</option>
          <option value="zone">Zona</option>
          <option value="maintenance">Pemeliharaan</option>
          <option value="configuration">Konfigurasi</option>
          <option value="incident">Insiden</option>
        </select>
        <button type="button" onClick={() => {
          setLoading(true);
          void loadEvents();
        }} disabled={loading} className="btn-secondary-white px-3 py-2 text-xs">
          <RefreshCw size={14} /> Muat ulang
        </button>
      </div>

      {error && <div role="alert" className="border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>}

      <MotionSection delay={0.05} className="panel overflow-hidden">
        {loading ? (
          <div className="flex h-48 items-center justify-center"><Loader2 className="animate-spin text-sky-600" /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="custom-table">
              <thead><tr><th>Waktu</th><th>Pengguna</th><th>Aksi</th><th>Jenis</th><th>Rincian</th></tr></thead>
              <tbody>
                {events.map((event) => (
                  <tr key={event._id}>
                    <td className="font-mono text-xs text-slate-600">{new Date(event.timestamp).toLocaleString("id-ID")}</td>
                    <td>{event.actor?.name || event.actor?.email || "System"}</td>
                    <td>{actionLabels[event.action] || event.action}</td>
                    <td>{entityLabels[event.entity_type] || event.entity_type}</td>
                    <td>{getDetails(event)}</td>
                  </tr>
                ))}
                {!events.length && <tr><td colSpan={5} className="py-10 text-center text-slate-500">Belum ada aktivitas.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </MotionSection>
    </div>
  );
}
