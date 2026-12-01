"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Download, FileSpreadsheet, FileText } from "lucide-react";
import { exportToCsv } from "@/lib/csv";
import { ExportOptions, exportToExcel, exportToPdf } from "@/lib/export";

interface ExportMenuProps {
  disabled?: boolean;
  label?: string;
  getOptions: () => ExportOptions;
}

export default function ExportMenu({
  disabled = false,
  label = "Unduh Laporan",
  getOptions,
}: ExportMenuProps) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const handleExport = (format: "xlsx" | "pdf" | "csv") => {
    setOpen(false);
    const opts = getOptions();
    if (!opts.rows.length) return;
    if (format === "xlsx") {
      exportToExcel(opts);
    } else if (format === "pdf") {
      exportToPdf(opts);
    } else {
      exportToCsv(`${opts.filenameBase}.csv`, opts.headers, opts.rows);
    }
  };

  return (
    <div className="relative inline-block shrink-0" ref={menuRef}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        className="btn-secondary-white flex-nowrap px-3 py-1.5 text-xs disabled:opacity-50"
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <Download size={14} />
        <span>{label}</span>
        <ChevronDown size={13} className={`transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-1.5 w-44 border border-slate-200 bg-white p-1 z-50"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => handleExport("xlsx")}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 cursor-pointer"
          >
            <FileSpreadsheet size={14} className="text-emerald-600" />
            Excel (.xlsx)
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => handleExport("pdf")}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
          >
            <FileText size={14} className="text-rose-600" />
            PDF (.pdf)
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => handleExport("csv")}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Download size={14} className="text-slate-500" />
            CSV (.csv)
          </button>
        </div>
      )}
    </div>
  );
}
