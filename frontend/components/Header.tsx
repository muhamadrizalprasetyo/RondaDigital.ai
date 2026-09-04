"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { MapPin, Bell, ChevronDown, LogOut } from "lucide-react";
import { clearSession, UserProfile } from "@/lib/auth";

interface HeaderProps {
  status?: string;
  location?: string;
  deviceName?: string;
  user?: UserProfile | null;
}

export default function Header({
  status = "NORMAL",
  location = "Zone 1 - Kilang Utama",
  deviceName = "esp32-zone1",
  user,
}: HeaderProps) {
  const router = useRouter();
  const [userName, setUserName] = useState(user?.name || "Rizal Perdana");
  const [userRole, setUserRole] = useState(user?.role || "Operator K3");

  useEffect(() => {
    if (user?.name) setUserName(user.name);
    if (user?.role) setUserRole(user.role);
  }, [user]);

  const handleLogout = () => {
    clearSession();
    router.push("/login");
  };

  const getInitials = (name: string) => {
    const parts = name.split(" ");
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return name.substring(0, 2).toUpperCase();
  };

  return (
    <header className="h-14 bg-white border-b border-slate-200 px-6 flex items-center justify-between sticky top-0 z-30">
      {/* Left: Device & Location Selector */}
      <div className="flex items-center gap-3 text-xs">
        <div className="flex items-center gap-2 text-slate-700 font-medium bg-slate-100/60 px-3 py-1.5 rounded-full border border-slate-200/80 cursor-pointer hover:bg-slate-100/90 transition-all">
          <MapPin size={14} className="text-sky-600" />
          <span>{location}</span>
          <span className="text-slate-400 font-mono text-[11px]">({deviceName})</span>
          <ChevronDown size={13} className="text-slate-400 ml-0.5" />
        </div>
      </div>

      {/* Right: Actions & Profile */}
      <div className="flex items-center gap-4 text-xs">
        <button
          className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100/80 rounded-full transition-colors relative"
          title="Notifikasi"
        >
          <Bell size={16} />
          <span className="absolute top-1 right-1 w-1.5 h-1.5 bg-sky-600 rounded-full ring-2 ring-white" />
        </button>

        <div className="h-4 w-[1px] bg-slate-200/80" />

        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-slate-900 text-white font-medium text-xs flex items-center justify-center font-mono shadow-xs">
            {getInitials(userName)}
          </div>
          <div className="flex flex-col text-left">
            <span className="font-semibold text-slate-900 leading-none">{userName}</span>
            <span className="text-[10px] text-slate-500 mt-0.5 font-medium">{userRole}</span>
          </div>
        </div>

        <button
          onClick={handleLogout}
          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors ml-1"
          title="Keluar (Logout)"
        >
          <LogOut size={16} />
        </button>
      </div>
    </header>
  );
}

