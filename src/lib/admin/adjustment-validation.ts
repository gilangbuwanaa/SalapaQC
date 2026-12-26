import { z } from "zod";

export const adjustmentCategories = ["Stock opname", "Barang rusak", "Barang hilang", "Lainnya"] as const;

export const adjustmentInputSchema = z.object({
  idempotency_key: z.uuid(),
  item_id: z.uuid(),
  tanggal: z.iso.date(),
  jumlah: z.number().int().refine((value) => value !== 0, "Jumlah penyesuaian tidak boleh nol."),
  kategori: z.enum(adjustmentCategories),
  alasan: z.string().trim().min(1, "Alasan wajib diisi.").max(500),
});

export function sanitizeHistorySearch(value: string | undefined): string {
  return (value ?? "").normalize("NFKC").replace(/[^\p{L}\p{N} -]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 80);
}
