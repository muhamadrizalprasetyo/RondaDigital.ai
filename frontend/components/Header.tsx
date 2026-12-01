"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Image from "next/image";
import { MapPin, Bell, ChevronDown, LogOut, Settings2 } from "lucide-react";
import { clearSession, UserProfile } from "@/lib/auth";
import { apiFetch } from "@/lib/api";

interface HeaderProps {
  location?: string;
  deviceName?: string;
  user?: UserProfile | null;
}

interface ZoneSummary {
  _id: string;
  name: string;
  location: string;
  device_ids: string[];
  active: boolean;
}

const PAGE_TITLES: Record<string, string> = {
  "/dashboard": "Dasbor Pemantauan",
  "/analytics": "Analitik & Tren",
  "/alerts": "Log Insiden",
  "/devices": "Kontrol Perangkat",
  "/reports": "Laporan",
  "/zones": "Manajemen Zona",
  "/maintenance": "Jadwal Pemeliharaan",
  "/activity": "Log Aktivitas",
  "/ai-assistant": "Asisten AI",
  "/settings": "Pengaturan",
};

export default function Header({
  location = "Zone 1 - Sekretariat HMTI",
  deviceName = "esp32-zone1",
  user,
}: HeaderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const dropdownRef = useRef<HTMLDivElement>(null);

  const [zones, setZones] = useState<ZoneSummary[]>([]);
  const [selectedLabel, setSelectedLabel] = useState(location);
  const [selectedDevice, setSelectedDevice] = useState(deviceName);
  const [zoneMenuOpen, setZoneMenuOpen] = useState(false);
  const [openIncidents, setOpenIncidents] = useState(0);

  const userName = user?.name || "Pengguna";
  const userRole = user?.role || "Akun";
  const pageTitle =
    Object.entries(PAGE_TITLES).find(([prefix]) => pathname.startsWith(prefix))?.[1] ||
    "RondaDigital.ai";

  useEffect(() => {
    let active = true;
    apiFetch<{ data: ZoneSummary[] }>("/api/zones")
      .then((res) => {
        if (!active || !res.data?.length) return;
        setZones(res.data);
        const firstActive = res.data.find((z) => z.active) || res.data[0];
        if (firstActive) {
          setSelectedLabel(firstActive.location ? `${firstActive.name} - ${firstActive.location}` : firstActive.name);
          setSelectedDevice(firstActive.device_ids[0] || deviceName);
        }
      })
      .catch(() => {
        // Fallback to default props when zones API is unavailable
      });

    apiFetch<{ count: number }>("/api/incidents?resolved=false&limit=100")
      .then((res) => {
        if (active) setOpenIncidents(res.count || 0);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [pathname, deviceName]);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setZoneMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const handleLogout = () => {
    clearSession();
    router.push("/login");
  };

  return (
    <header className="header-shell">
      <div className="header-left gap-3">
        <h1 className="hidden sm:block text-sm font-extrabold text-slate-900 tracking-tight">
          {pageTitle}
        </h1>

        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setZoneMenuOpen((prev) => !prev)}
            className="location-pill cursor-pointer hover:border-slate-300 transition-colors"
            aria-expanded={zoneMenuOpen}
            aria-label="Pilih zona aktif"
          >
            <MapPin size={14} className="location-icon" />
            <span>{selectedLabel}</span>
            <span className="location-code">({selectedDevice})</span>
            <ChevronDown size={13} className={`chevron-icon transition-transform ${zoneMenuOpen ? "rotate-180" : ""}`} />
          </button>

          {zoneMenuOpen && (
            <div className="absolute left-0 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg z-50">
              {zones.length > 0 ? (
                <div className="max-h-60 overflow-y-auto space-y-0.5">
                  {zones.map((zone) => {
                    const label = zone.location ? `${zone.name} - ${zone.location}` : zone.name;
                    const dev = zone.device_ids[0] || "belum ada perangkat";
                    return (
                      <button
                        key={zone._id}
                        type="button"
                        onClick={() => {
                          setSelectedLabel(label);
                          setSelectedDevice(dev);
                          setZoneMenuOpen(false);
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg text-xs hover:bg-slate-50 flex items-center justify-between gap-2"
                      >
                        <span className="font-semibold text-slate-800 truncate">{label}</span>
                        <span className="font-mono text-[11px] text-slate-500 shrink-0">{dev}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="px-3 py-2 text-xs text-slate-500">
                  Belum ada zona terdaftar.
                </div>
              )}
              <div className="border-t border-slate-100 mt-1 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setZoneMenuOpen(false);
                    router.push("/zones");
                  }}
                  className="w-full text-left px-3 py-1.5 rounded-lg text-xs font-semibold text-sky-700 hover:bg-sky-50 flex items-center gap-2"
                >
                  <Settings2 size={13} /> Kelola Zona
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="header-right">
        <button
          className="header-icon-button relative"
          onClick={() => router.push("/alerts")}
          title={openIncidents > 0 ? `${openIncidents} insiden aktif` : "Buka peringatan"}
          aria-label="Buka peringatan"
          type="button"
        >
          <Bell size={16} />
          {openIncidents > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center leading-none">
              {openIncidents > 99 ? "99+" : openIncidents}
            </span>
          )}
        </button>

        <div className="profile-block">
          <Image
            src="/admin-avatar.jpg"
            alt="Foto profil contoh"
            width={32}
            height={32}
            className="profile-avatar"
          />
          <div className="profile-meta">
            <span>{userName}</span>
            <small>{userRole}</small>
          </div>
        </div>

        <button
          onClick={handleLogout}
          className="logout-button"
          title="Keluar (Logout)"
          aria-label="Logout"
          type="button"
        >
          <LogOut size={16} />
        </button>
      </div>
    </header>
  );
}

