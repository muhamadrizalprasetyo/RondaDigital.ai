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
  { href: "/dashboard",    label: "Dasbor Pemantauan",       icon: LayoutDashboard },
  { href: "/analytics",    label: "Analitik & Tren",         icon: BarChart3 },
  { href: "/alerts",       label: "Log Insiden",             icon: ShieldAlert },
  { href: "/devices",      label: "Kontrol Perangkat",       icon: Sliders },
  { href: "/ai-assistant", label: "Asisten AI",              icon: Bot },
  { href: "/settings",     label: "Pengaturan Sistem",       icon: Settings },
];

export default function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="w-56 min-w-[224px] bg-white border-r border-slate-200 flex flex-col fixed top-0 bottom-0 left-0 z-40">
      {/* Brand Header */}
      <div className="p-3.5 border-b border-slate-200 flex items-center justify-between bg-white">
        <Link href="/dashboard" className="block w-full">
          <div className="relative w-full h-9 flex items-center justify-start px-1">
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

      {/* Nav Section */}
      <nav className="flex-1 p-2 space-y-0.5 overflow-y-auto text-xs">
        <div className="text-[10px] font-bold text-slate-400 my-2 px-2 uppercase tracking-wider font-mono">
          Navigasi
        </div>
        {navItems.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || (href !== "/" && pathname.startsWith(href));
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-md font-medium transition-colors ${
                active
                  ? "bg-slate-100 text-slate-900 font-semibold border-l-2 border-sky-600"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <Icon
                size={16}
                className={active ? "text-sky-600" : "text-slate-400"}
              />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Footer Info */}
      <div className="p-3 border-t border-slate-200 bg-slate-50 text-[11px] text-slate-500 font-mono flex items-center gap-2">
        <Cpu size={14} className="text-slate-400" />
        <span>ESP32-S3 · Mosquitto</span>
      </div>
    </aside>
  );
}
