import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export type CellValue = string | number | null | undefined;

export interface ExportOptions {
  filenameBase: string;
  sheetName?: string;
  title: string;
  subtitle?: string;
  summary?: Array<{ label: string; value: string | number }>;
  headers: string[];
  rows: CellValue[][];
  orientation?: "portrait" | "landscape";
}

export function exportToExcel({
  filenameBase,
  sheetName = "Laporan",
  title,
  subtitle,
  summary,
  headers,
  rows,
}: ExportOptions): void {
  if (!rows.length) return;

  const aoa: CellValue[][] = [[title]];
  if (subtitle) aoa.push([subtitle]);
  aoa.push([`Dicetak pada: ${new Date().toLocaleString("id-ID")} WIB`]);
  aoa.push([]);

  if (summary?.length) {
    aoa.push(["Ringkasan", "Nilai"]);
    summary.forEach((item) => aoa.push([item.label, item.value]));
    aoa.push([]);
  }

  aoa.push(headers);
  rows.forEach((row) => aoa.push(row.map((cell) => cell ?? "")));

  const worksheet = XLSX.utils.aoa_to_sheet(aoa);

  // Auto-fit column widths
  const colCount = Math.max(headers.length, 2);
  worksheet["!cols"] = Array.from({ length: colCount }, (_, colIdx) => {
    const maxLen = aoa.reduce((max, row) => {
      const val = row[colIdx];
      const len = val === null || val === undefined ? 0 : String(val).length;
      return Math.max(max, len);
    }, 10);
    return { wch: Math.min(maxLen + 4, 40) };
  });

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, `${filenameBase}.xlsx`);
}

export function exportToPdf({
  filenameBase,
  title,
  subtitle,
  summary,
  headers,
  rows,
  orientation = "landscape",
}: ExportOptions): void {
  if (!rows.length) return;

  const doc = new jsPDF({ orientation, unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 36;

  // Header banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 64, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("RondaDigital.ai", marginX, 26);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(title, marginX, 44);

  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  const printedAt = `Dicetak: ${new Date().toLocaleString("id-ID")} WIB`;
  doc.text(printedAt, pageWidth - marginX, 26, { align: "right" });
  if (subtitle) {
    doc.text(subtitle, pageWidth - marginX, 44, { align: "right" });
  }

  let cursorY = 82;

  if (summary?.length) {
    autoTable(doc, {
      startY: cursorY,
      margin: { left: marginX, right: marginX },
      head: [["Ringkasan", "Nilai"]],
      body: summary.map((item) => [item.label, String(item.value)]),
      theme: "grid",
      styles: { fontSize: 8.5, cellPadding: 4, textColor: [15, 23, 42] },
      headStyles: { fillColor: [241, 245, 249], textColor: [51, 65, 85], fontStyle: "bold" },
      columnStyles: { 0: { cellWidth: 180, fontStyle: "bold" } },
    });
    const lastTable = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable;
    cursorY = (lastTable?.finalY ?? cursorY) + 14;
  }

  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX },
    head: [headers],
    body: rows.map((row) => row.map((cell) => (cell === null || cell === undefined ? "" : String(cell)))),
    theme: "striped",
    styles: { fontSize: 8.5, cellPadding: 5, textColor: [15, 23, 42] },
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: "bold" },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    didDrawPage: (data) => {
      const pageCount = doc.getNumberOfPages();
      const pageHeight = doc.internal.pageSize.getHeight();
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Halaman ${data.pageNumber} dari ${pageCount}`,
        pageWidth - marginX,
        pageHeight - 18,
        { align: "right" },
      );
      doc.text("RondaDigital.ai — Sistem Pemantauan IIoT", marginX, pageHeight - 18);
    },
  });

  doc.save(`${filenameBase}.pdf`);
}
