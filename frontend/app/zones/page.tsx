"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { MotionSection } from "@/components/MotionPrimitives";
import { apiFetch } from "@/lib/api";

interface Zone {
  _id: string;
  name: string;
  location: string;
  device_ids: string[];
  active: boolean;
}

interface ZonesResponse {
  data: Zone[];
  devices: Array<{ device_id: string; location: string }>;
}

interface ZoneForm {
  name: string;
  location: string;
  device_ids: string[];
  active: boolean;
}

const EMPTY_FORM: ZoneForm = { name: "", location: "", device_ids: [], active: true };

export default function ZonesPage() {
  const [zones, setZones] = useState<Zone[]>([]);
  const [devices, setDevices] = useState<ZonesResponse["devices"]>([]);
  const [form, setForm] = useState<ZoneForm>(EMPTY_FORM);
  const [customDevice, setCustomDevice] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const loadZones = useCallback(async () => {
    try {
      const result = await apiFetch<ZonesResponse>("/api/zones");
      setError("");
      setZones(result.data);
      setDevices(result.devices);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Zona gagal dimuat.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiFetch<ZonesResponse>("/api/zones")
      .then((result) => {
        if (!active) return;
        setZones(result.data);
        setDevices(result.devices);
        setError("");
      })
      .catch((err: Error) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const deviceIds = useMemo(
    () => Array.from(new Set([
      ...devices.map((device) => device.device_id),
      ...zones.flatMap((zone) => zone.device_ids),
      ...form.device_ids,
    ])).sort(),
    [devices, zones, form.device_ids],
  );

  const addCustomDevice = () => {
    const trimmed = customDevice.trim();
    if (!trimmed) return;
    if (!form.device_ids.includes(trimmed)) {
      setForm((current) => ({
        ...current,
        device_ids: [...current.device_ids, trimmed],
      }));
    }
    setCustomDevice("");
  };

  const toggleDevice = (deviceId: string) => {
    setForm((current) => ({
      ...current,
      device_ids: current.device_ids.includes(deviceId)
        ? current.device_ids.filter((id) => id !== deviceId)
        : [...current.device_ids, deviceId],
    }));
  };

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setEditingId(null);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const endpoint = editingId ? `/api/zones/${editingId}` : "/api/zones";
      await apiFetch(endpoint, {
        method: editingId ? "PATCH" : "POST",
        body: JSON.stringify(form),
      });
      resetForm();
      setLoading(true);
      await loadZones();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Zona gagal disimpan.");
    } finally {
      setSaving(false);
    }
  };

  const editZone = (zone: Zone) => {
    setEditingId(zone._id);
    setForm({
      name: zone.name,
      location: zone.location,
      device_ids: zone.device_ids,
      active: zone.active,
    });
  };

  const deleteZone = async (zone: Zone) => {
    if (!window.confirm(`Hapus zona "${zone.name}"?`)) return;
    setError("");
    try {
      await apiFetch(`/api/zones/${zone._id}`, { method: "DELETE" });
      if (editingId === zone._id) resetForm();
      setLoading(true);
      await loadZones();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Zona gagal dihapus.");
    }
  };

  return (
    <div className="space-y-5">
      {error && <div role="alert" className="border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>}

      <MotionSection delay={0.04} className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(280px,360px)_1fr]">
        <form onSubmit={submit} className="panel h-fit space-y-4 p-5">
          <div>
            <label htmlFor="zone-name" className="mb-1 block text-xs font-semibold text-slate-700">Nama zona</label>
            <input id="zone-name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required maxLength={80} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500" />
          </div>
          <div>
            <label htmlFor="zone-location" className="mb-1 block text-xs font-semibold text-slate-700">Lokasi</label>
            <input id="zone-location" value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} maxLength={160} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500" />
          </div>
          <fieldset>
            <legend className="mb-2 text-xs font-semibold text-slate-700">Perangkat</legend>
            <div className="flex gap-2 mb-2">
              <input
                type="text"
                value={customDevice}
                onChange={(e) => setCustomDevice(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addCustomDevice();
                  }
                }}
                placeholder="Tambah ID perangkat (mis. esp32-zone2)"
                className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono outline-none focus:border-sky-500"
              />
              <button
                type="button"
                onClick={addCustomDevice}
                className="btn-secondary-white px-2.5 py-1.5 text-xs"
              >
                Tambah
              </button>
            </div>
            {deviceIds.length ? (
              <div className="max-h-40 space-y-2 overflow-y-auto rounded-lg border border-slate-200 p-3">
                {deviceIds.map((deviceId) => (
                  <label key={deviceId} className="flex items-center gap-2 text-sm text-slate-700">
                    <input type="checkbox" checked={form.device_ids.includes(deviceId)} onChange={() => toggleDevice(deviceId)} />
                    <span className="font-mono text-xs">{deviceId}</span>
                  </label>
                ))}
              </div>
            ) : <p className="text-xs text-slate-500">Belum ada perangkat terdeteksi.</p>}
          </fieldset>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={form.active} onChange={(event) => setForm({ ...form, active: event.target.checked })} />
            Aktif
          </label>
          <div className="flex gap-2">
            <button type="submit" disabled={saving} className="btn-primary-blue">
              {saving ? <Loader2 size={14} className="animate-spin" /> : editingId ? <Pencil size={14} /> : <Plus size={14} />}
              {editingId ? "Simpan" : "Tambah zona"}
            </button>
            {editingId && <button type="button" onClick={resetForm} className="btn-secondary-white px-3 py-2 text-xs">Batal</button>}
          </div>
        </form>

        <div className="panel overflow-hidden">
          {loading ? (
            <div className="flex h-48 items-center justify-center"><Loader2 className="animate-spin text-sky-600" /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="custom-table">
                <thead><tr><th>Zona</th><th>Lokasi</th><th>Perangkat</th><th>Status</th><th>Aksi</th></tr></thead>
                <tbody>
                  {zones.map((zone) => (
                    <tr key={zone._id}>
                      <td className="font-semibold">{zone.name}</td>
                      <td>{zone.location || "—"}</td>
                      <td>{zone.device_ids.join(", ") || "—"}</td>
                      <td>
                        <span className={`status-pill ${zone.active ? "status-normal" : "bg-slate-100 text-slate-600 border-slate-200"}`}>
                          {zone.active ? "Aktif" : "Nonaktif"}
                        </span>
                      </td>
                      <td>
                        <div className="flex gap-2">
                          <button type="button" onClick={() => editZone(zone)} aria-label={`Ubah ${zone.name}`} className="btn-secondary-white px-2 py-1"><Pencil size={14} /></button>
                          <button type="button" onClick={() => void deleteZone(zone)} aria-label={`Hapus ${zone.name}`} className="btn-secondary-white px-2 py-1 text-rose-600"><Trash2 size={14} /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!zones.length && <tr><td colSpan={5} className="py-10 text-center text-slate-500">Belum ada zona.</td></tr>}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </MotionSection>
    </div>
  );
}
