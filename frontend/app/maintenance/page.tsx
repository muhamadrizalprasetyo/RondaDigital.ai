"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { Check, Loader2, Pencil, RotateCcw, Trash2, Wrench } from "lucide-react";
import { MotionSection } from "@/components/MotionPrimitives";
import { apiFetch } from "@/lib/api";

type MaintenanceStatus = "planned" | "completed" | "cancelled";

interface MaintenanceRecord {
  _id: string;
  device_id: string;
  task: string;
  scheduled_at: string;
  status: MaintenanceStatus;
  notes: string;
  completed_at?: string | null;
}

interface ZoneDevicesResponse {
  data: Array<{ device_ids: string[] }>;
  devices: Array<{ device_id: string }>;
}

const localDateTime = (date: Date) => {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
};

const statusLabels: Record<MaintenanceStatus, string> = {
  planned: "Terjadwal",
  completed: "Selesai",
  cancelled: "Dibatalkan",
};

const statusClasses: Record<MaintenanceStatus, string> = {
  planned: "status-warning",
  completed: "status-normal",
  cancelled: "bg-slate-100 text-slate-600 border-slate-200",
};

export default function MaintenancePage() {
  const [records, setRecords] = useState<MaintenanceRecord[]>([]);
  const [deviceIds, setDeviceIds] = useState<string[]>([]);
  const [deviceId, setDeviceId] = useState("");
  const [task, setTask] = useState("");
  const [scheduledAt, setScheduledAt] = useState(() => localDateTime(new Date()));
  const [notes, setNotes] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | MaintenanceStatus>("all");
  const [deviceFilter, setDeviceFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const buildQuery = useCallback(() => {
    const params = new URLSearchParams();
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (deviceFilter !== "all") params.set("device_id", deviceFilter);
    const qs = params.toString();
    return qs ? `?${qs}` : "";
  }, [statusFilter, deviceFilter]);

  const loadRecords = useCallback(async () => {
    try {
      const result = await apiFetch<{ data: MaintenanceRecord[] }>(`/api/maintenance${buildQuery()}`);
      setError("");
      setRecords(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Jadwal pemeliharaan gagal dimuat.");
    } finally {
      setLoading(false);
    }
  }, [buildQuery]);

  useEffect(() => {
    let active = true;
    apiFetch<{ data: MaintenanceRecord[] }>(`/api/maintenance${buildQuery()}`)
      .then((result) => {
        if (!active) return;
        setRecords(result.data);
        setError("");
      })
      .catch((err: Error) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [buildQuery]);

  useEffect(() => {
    apiFetch<ZoneDevicesResponse>("/api/zones")
      .then(({ data, devices }) => {
        const ids = Array.from(new Set([
          ...devices.map((device) => device.device_id),
          ...data.flatMap((zone) => zone.device_ids),
        ])).sort();
        setDeviceIds(ids);
        setDeviceId((current) => current || ids[0] || "");
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setTask("");
    setNotes("");
    setScheduledAt(localDateTime(new Date()));
  };

  const startEdit = (record: MaintenanceRecord) => {
    setEditingId(record._id);
    setDeviceId(record.device_id);
    setTask(record.task);
    setScheduledAt(localDateTime(new Date(record.scheduled_at)));
    setNotes(record.notes || "");
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      if (editingId) {
        await apiFetch(`/api/maintenance/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify({
            task,
            scheduled_at: new Date(scheduledAt).toISOString(),
            notes,
          }),
        });
      } else {
        await apiFetch("/api/maintenance", {
          method: "POST",
          body: JSON.stringify({
            device_id: deviceId,
            task,
            scheduled_at: new Date(scheduledAt).toISOString(),
            notes,
          }),
        });
      }
      resetForm();
      setLoading(true);
      await loadRecords();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Jadwal gagal disimpan.");
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (record: MaintenanceRecord, status: MaintenanceStatus) => {
    setError("");
    try {
      await apiFetch(`/api/maintenance/${record._id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setLoading(true);
      await loadRecords();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Status gagal diperbarui.");
    }
  };

  const deleteRecord = async (record: MaintenanceRecord) => {
    if (!window.confirm(`Hapus jadwal "${record.task}"?`)) return;
    setError("");
    try {
      await apiFetch(`/api/maintenance/${record._id}`, { method: "DELETE" });
      if (editingId === record._id) resetForm();
      setLoading(true);
      await loadRecords();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Jadwal gagal dihapus.");
    }
  };

  return (
    <div className="space-y-5">
      {error && <div role="alert" className="border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 rounded-lg">{error}</div>}

      <MotionSection delay={0.04}>
      <form onSubmit={submit} className="panel grid grid-cols-1 gap-4 p-5 md:grid-cols-2 xl:grid-cols-5">
        <div>
          <label htmlFor="maintenance-device" className="mb-1 block text-xs font-semibold text-slate-700">Perangkat</label>
          {deviceIds.length ? (
            <select
              id="maintenance-device"
              value={deviceId}
              onChange={(event) => setDeviceId(event.target.value)}
              disabled={Boolean(editingId)}
              required
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500 disabled:bg-slate-100"
            >
              {deviceIds.map((id) => <option key={id} value={id}>{id}</option>)}
            </select>
          ) : (
            <input
              id="maintenance-device"
              value={deviceId}
              onChange={(event) => setDeviceId(event.target.value)}
              disabled={Boolean(editingId)}
              required
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500 disabled:bg-slate-100"
            />
          )}
        </div>
        <div>
          <label htmlFor="maintenance-task" className="mb-1 block text-xs font-semibold text-slate-700">Pekerjaan</label>
          <input id="maintenance-task" value={task} onChange={(event) => setTask(event.target.value)} required maxLength={160} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500" />
        </div>
        <div>
          <label htmlFor="maintenance-date" className="mb-1 block text-xs font-semibold text-slate-700">Jadwal</label>
          <input id="maintenance-date" type="datetime-local" value={scheduledAt} onChange={(event) => setScheduledAt(event.target.value)} required className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500" />
        </div>
        <div>
          <label htmlFor="maintenance-notes" className="mb-1 block text-xs font-semibold text-slate-700">Catatan</label>
          <input id="maintenance-notes" value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={1000} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500" />
        </div>
        <div className="flex items-end gap-2">
          <button type="submit" disabled={saving} className="btn-primary-blue flex-1 justify-center">
            {saving ? <Loader2 size={14} className="animate-spin" /> : editingId ? <Pencil size={14} /> : <Wrench size={14} />}
            {editingId ? "Simpan" : "Jadwalkan"}
          </button>
          {editingId && (
            <button type="button" onClick={resetForm} className="btn-secondary-white px-3 py-2 text-xs">
              Batal
            </button>
          )}
        </div>
      </form>
      </MotionSection>

      <div className="flex flex-wrap justify-end gap-2">
        <select
          value={deviceFilter}
          onChange={(event) => {
            setLoading(true);
            setDeviceFilter(event.target.value);
          }}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500"
          aria-label="Filter perangkat"
        >
          <option value="all">Semua perangkat</option>
          {deviceIds.map((id) => <option key={id} value={id}>{id}</option>)}
        </select>
        <select
          value={statusFilter}
          onChange={(event) => {
            setLoading(true);
            setStatusFilter(event.target.value as "all" | MaintenanceStatus);
          }}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500"
          aria-label="Filter status"
        >
          <option value="all">Semua status</option>
          <option value="planned">Terjadwal</option>
          <option value="completed">Selesai</option>
          <option value="cancelled">Dibatalkan</option>
        </select>
      </div>

      <MotionSection delay={0.1} className="panel overflow-hidden">
        {loading ? (
          <div className="flex h-48 items-center justify-center"><Loader2 className="animate-spin text-sky-600" /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="custom-table">
              <thead><tr><th>Jadwal</th><th>Perangkat</th><th>Pekerjaan</th><th>Catatan</th><th>Status</th><th>Aksi</th></tr></thead>
              <tbody>
                {records.map((record) => (
                  <tr key={record._id}>
                    <td className="font-mono text-xs">
                      <div>{new Date(record.scheduled_at).toLocaleString("id-ID")}</div>
                      {record.completed_at && (
                        <div className="text-[11px] text-emerald-700 mt-0.5">
                          Selesai: {new Date(record.completed_at).toLocaleString("id-ID")}
                        </div>
                      )}
                    </td>
                    <td className="font-mono">{record.device_id}</td>
                    <td>{record.task}</td>
                    <td>{record.notes || "—"}</td>
                    <td>
                      <span className={`status-pill ${statusClasses[record.status]}`}>
                        {statusLabels[record.status]}
                      </span>
                    </td>
                    <td>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => startEdit(record)} title="Ubah" className="btn-secondary-white px-2 py-1"><Pencil size={14} /></button>
                        {record.status === "planned" ? (
                          <>
                            <button type="button" onClick={() => void updateStatus(record, "completed")} title="Tandai selesai" className="btn-secondary-white px-2 py-1 text-emerald-700"><Check size={14} /></button>
                            <button type="button" onClick={() => void updateStatus(record, "cancelled")} title="Batalkan" className="btn-secondary-white px-2 py-1 text-slate-600">Batal</button>
                          </>
                        ) : (
                          <button type="button" onClick={() => void updateStatus(record, "planned")} title="Kembalikan ke terjadwal" className="btn-secondary-white px-2 py-1 text-sky-700"><RotateCcw size={14} /></button>
                        )}
                        <button type="button" onClick={() => void deleteRecord(record)} title="Hapus" className="btn-secondary-white px-2 py-1 text-rose-600"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!records.length && <tr><td colSpan={6} className="py-10 text-center text-slate-500">Belum ada jadwal pemeliharaan.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </MotionSection>
    </div>
  );
}
