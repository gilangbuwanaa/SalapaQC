import { z } from "zod";

export const ITEM_UNITS = ["BUK", "PCS", "PACK", "RIM", "LBR", "SET", "ROLL", "BOT"] as const;

export const itemInputSchema = z.object({
  nama: z.string().trim().min(1, "Nama barang wajib diisi.").max(160, "Nama maksimal 160 karakter."),
  satuan: z.enum(ITEM_UNITS),
  stok_minimum: z.number().int().min(0, "Stok minimum tidak boleh negatif."),
});

export type ItemInput = z.infer<typeof itemInputSchema>;
