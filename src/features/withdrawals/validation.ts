import { z } from "zod";

export const withdrawalDepartments = ["BISCUIT", "CANDY", "PM", "RM", "LAB", "DEPT LAINNYA"] as const;
export const withdrawalShifts = [1, 2, 3, 0] as const;

export const withdrawalPayloadSchema = z.object({
  idempotency_key: z.uuid(),
  tanggal: z.iso.date(),
  bagian: z.enum(withdrawalDepartments),
  shift: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(0)]),
  nama: z.string().trim().min(1, "Nama wajib diisi.").max(160),
  nik: z.string().trim().min(1, "NIK wajib diisi.").max(80),
  items: z.array(z.object({ item_id: z.uuid(), jumlah: z.number().int().positive().max(100000) })).min(1).max(100),
  website: z.string().max(0).optional(),
}).superRefine((payload, context) => {
  if (new Set(payload.items.map((item) => item.item_id)).size !== payload.items.length) {
    context.addIssue({ code: "custom", message: "Barang yang sama hanya boleh dipilih satu kali.", path: ["items"] });
  }
});

export type WithdrawalPayload = z.infer<typeof withdrawalPayloadSchema>;

export function isPublicWithdrawalDateAllowed(date: string, today: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today) return false;
  const prior = new Date(`${today}T00:00:00.000Z`);
  prior.setUTCDate(prior.getUTCDate() - 1);
  return date >= prior.toISOString().slice(0, 10);
}

export function publicItemDto(value: unknown) {
  if (!value || typeof value !== "object") return null;
  const item = value as Record<string, unknown>;
  if (typeof item.id !== "string" || typeof item.nama !== "string" || typeof item.satuan !== "string" || typeof item.stok_tersedia !== "number") return null;
  return { id: item.id, nama: item.nama, satuan: item.satuan, stok_tersedia: item.stok_tersedia };
}
