import ExcelJS from "exceljs";
import { requireAdmin } from "@/features/auth/require-admin";

export async function GET() {
  await requireAdmin();
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("Barang");
  worksheet.columns = [
    { header: "nama", key: "nama", width: 34 },
    { header: "satuan", key: "satuan", width: 16 },
    { header: "stok_minimum", key: "stok_minimum", width: 20 },
    { header: "stok_awal", key: "stok_awal", width: 16 },
  ];
  worksheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  worksheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF176B57" } };
  worksheet.views = [{ state: "frozen", ySplit: 1 }];
  worksheet.autoFilter = "A1:D1";
  worksheet.getCell("B2").note = "Pilihan satuan: BUK, PCS, PACK, RIM, LBR, SET, ROLL, BOT.";
  worksheet.getCell("C2").note = "Kosong = 0. Isi bilangan bulat tidak negatif.";
  worksheet.getCell("D2").note = "Kosong = 0. Stok awal positif dicatat sebagai barang masuk.";

  const bytes = await workbook.xlsx.writeBuffer();
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="template-master-barang-salapaqc.xlsx"',
      "Cache-Control": "private, no-store",
    },
  });
}
