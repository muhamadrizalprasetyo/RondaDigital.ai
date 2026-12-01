"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import {
  LayoutDashboard,
  BarChart3,
  ShieldAlert,
  Sliders,
  Bot,
  Settings,
  FileText,
  MapPinned,
  Wrench,
  History,
} from "lucide-react";

const navItems = [
  { href: "/dashboard", label: "Dasbor", icon: LayoutDashboard },
  { href: "/analytics", label: "Analitik & Tren", icon: BarChart3 },
  { href: "/alerts", label: "Log Insiden", icon: ShieldAlert },
  { href: "/devices", label: "Kontrol Perangkat", icon: Sliders },
  { href: "/reports", label: "Laporan", icon: FileText },
  { href: "/zones", label: "Zona", icon: MapPinned },
  { href: "/maintenance", label: "Pemeliharaan", icon: Wrench },
  { href: "/activity", label: "Aktivitas", icon: History },
  { href: "/ai-assistant", label: "Asisten", icon: Bot },
  { href: "/settings", label: "Pengaturan", icon: Settings },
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
        {navItems.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || (href !== "/" && pathname.startsWith(href));
          return (
            <Link
              key={href}
              href={href}
              className={`nav-item relative ${active ? "active" : ""}`}
            >
              {active && (
                <motion.span
                  layoutId="sidebar-active-indicator"
                  className="sidebar-active-bar"
                  transition={{ type: "spring", stiffness: 380, damping: 32 }}
                />
              )}
              <Icon size={16} className="nav-icon shrink-0" />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
