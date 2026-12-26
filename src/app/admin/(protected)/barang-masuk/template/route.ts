import ExcelJS from "exceljs";
import { requireAdmin } from "@/features/auth/require-admin";

export async function GET() {
  await requireAdmin();
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("Barang Masuk");
  worksheet.columns = [
    { header: "tanggal", key: "tanggal", width: 16, style: { numFmt: "yyyy-mm-dd" } },
    { header: "nama_barang", key: "nama_barang", width: 34 },
    { header: "jumlah", key: "jumlah", width: 14 },
    { header: "keterangan", key: "keterangan", width: 42 },
  ];
  worksheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  worksheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF176B57" } };
  worksheet.views = [{ state: "frozen", ySplit: 1 }];
  worksheet.autoFilter = "A1:D1";
  worksheet.getCell("A2").note = "Tanggal format yyyy-mm-dd. Tanggal masa depan tidak diterima.";
  worksheet.getCell("C2").note = "Bilangan bulat yang lebih besar dari nol.";
  worksheet.getCell("D2").note = "Opsional, maksimal 500 karakter.";

  const bytes = await workbook.xlsx.writeBuffer();
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="template-barang-masuk-salapaqc.xlsx"',
      "Cache-Control": "private, no-store",
    },
  });
}
