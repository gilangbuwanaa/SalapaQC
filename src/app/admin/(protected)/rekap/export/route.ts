import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { getInventoryReport } from "@/features/reports/data";
import { parseReportFilters } from "@/features/reports/filters";
import { requireAdmin } from "@/features/auth/require-admin";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const admin = await requireAdmin();
  const url = new URL(request.url);
  const filters = parseReportFilters({ dari: url.searchParams.get("dari") ?? undefined, sampai: url.searchParams.get("sampai") ?? undefined, barang: url.searchParams.get("barang") ?? undefined });
  if (filters.error) return NextResponse.json({ error: filters.error }, { status: 400, headers: { "Cache-Control": "private, no-store" } });
  const report = await getInventoryReport(admin.id, filters);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "SalapaQC";
  workbook.created = new Date();

  const stock = workbook.addWorksheet("Rekap Stok");
  stock.columns = [
    { header: "Barang", key: "barang", width: 32 }, { header: "Satuan", key: "satuan", width: 12 },
    { header: "Stok Awal", key: "stok_awal", width: 14 }, { header: "Masuk", key: "masuk", width: 14 },
    { header: "Keluar", key: "keluar", width: 14 }, { header: "Penyesuaian", key: "penyesuaian", width: 16 },
    { header: "Stok Akhir", key: "stok_akhir", width: 14 }, { header: "Status", key: "status", width: 14 },
    { header: "Keterangan", key: "keterangan", width: 48 },
  ];
  stock.addRows(report.items);
  report.items.forEach((row, index) => {
    stock.getCell(index + 2, 9).value = { richText: [{ text: row.keterangan || "-" }] };
  });
  const byDepartment = workbook.addWorksheet("Keluar per Bagian");
  byDepartment.columns = [{ header: "Barang", key: "barang", width: 32 }, { header: "Satuan", key: "satuan", width: 12 }, { header: "Bagian", key: "bagian", width: 18 }, { header: "Keluar", key: "keluar", width: 14 }];
  byDepartment.addRows(report.per_bagian);
  const byShift = workbook.addWorksheet("Keluar per Shift");
  byShift.columns = [{ header: "Barang", key: "barang", width: 32 }, { header: "Satuan", key: "satuan", width: 12 }, { header: "Shift", key: "shift", width: 12 }, { header: "Keluar", key: "keluar", width: 14 }];
  byShift.addRows(report.per_shift);
  for (const sheet of [stock, byDepartment, byShift]) {
    sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF147D64" } };
    sheet.views = [{ state: "frozen", ySplit: 1 }];
    sheet.autoFilter = { from: "A1", to: `${String.fromCharCode(64 + sheet.columnCount)}1` };
  }
  const file = await workbook.xlsx.writeBuffer();
  return new Response(file, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="rekap-stok_${filters.from}_${filters.to}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
