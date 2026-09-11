"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  BarChart3,
  ShieldAlert,
  Sliders,
  Bot,
  Settings,
  Cpu,
} from "lucide-react";

const navItems = [
  { href: "/dashboard", label: "Dasbor Pemantauan", icon: LayoutDashboard },
  { href: "/analytics", label: "Analitik & Tren", icon: BarChart3 },
  { href: "/alerts", label: "Log Insiden", icon: ShieldAlert },
  { href: "/devices", label: "Kontrol Perangkat", icon: Sliders },
  { href: "/ai-assistant", label: "Asisten AI", icon: Bot },
  { href: "/settings", label: "Pengaturan Sistem", icon: Settings },
];

export default function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="sidebar-shell">
      <div className="sidebar-brand">
        <Link href="/dashboard" className="brand-link">
          <div className="brand-mark">
            <Image
              src="/logopanjang.jpeg"
              alt="RondaDigital.ai"
              fill
              className="object-contain object-left"
              priority
            />
          </div>
        </Link>
      </div>

      <nav className="sidebar-nav" aria-label="Main navigation">
        <div className="sidebar-label">Navigasi</div>
        {navItems.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || (href !== "/" && pathname.startsWith(href));
          return (
            <Link
              key={href}
              href={href}
              className={`nav-item ${active ? "active" : ""}`}
            >
              <Icon size={16} className="nav-icon" />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="sidebar-footer">
        <Cpu size={14} className="footer-icon" />
        <span>ESP32-S3 · Mosquitto</span>
      </div>
    </aside>
  );
}
