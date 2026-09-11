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
    <header className="header-shell">
      <div className="header-left">
        <div className="location-pill">
          <MapPin size={14} className="location-icon" />
          <span>{location}</span>
          <span className="location-code">({deviceName})</span>
          <ChevronDown size={13} className="chevron-icon" />
        </div>
      </div>

      <div className="header-right">
        <button className="header-icon-button" title="Notifikasi" aria-label="Notifikasi">
          <Bell size={16} />
          <span className="notification-dot" />
        </button>

        <div className="profile-block">
          <div className="profile-avatar">{getInitials(userName)}</div>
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
        >
          <LogOut size={16} />
        </button>
      </div>
    </header>
  );
}

