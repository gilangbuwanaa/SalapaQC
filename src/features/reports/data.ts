import "server-only";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import type { ReportFilters } from "@/features/reports/filters";

export type InventoryReportRow = {
  item_id: string;
  barang: string;
  satuan: string;
  stok_awal: number;
  masuk: number;
  keluar: number;
  penyesuaian: number;
  stok_akhir: number;
  status: "Aman" | "Menipis" | "Habis";
  keterangan: string;
};
export type MovementGroup = { item_id: string; barang: string; satuan: string; keluar: number; bagian?: string; shift?: number };
export type InventoryReport = { items: InventoryReportRow[]; per_bagian: MovementGroup[]; per_shift: MovementGroup[] };

export async function getInventoryReport(adminId: string, filters: ReportFilters): Promise<InventoryReport> {
  const { data, error } = await createSupabaseServiceClient().rpc("admin_inventory_report", {
    p_admin_id: adminId,
    p_from: filters.from,
    p_to: filters.to,
    p_item_id: filters.itemId,
  });
  if (error || !data) throw new Error("Rekap tidak dapat dimuat. Pastikan migrasi Tahap 6 sudah dijalankan.");
  return data as InventoryReport;
}
