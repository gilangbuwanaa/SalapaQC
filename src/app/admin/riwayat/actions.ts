"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin/require-admin";
import { adjustmentCategories, adjustmentInputSchema } from "@/lib/admin/adjustment-validation";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { isNotFutureDate } from "@/lib/stock-in/validation";

export type VoidWithdrawalState = { error: string | null; message: string | null };
export type AdjustmentActionState = { error: string | null; message: string | null; nextKey: string | null };

const uuidSchema = z.uuid();

export async function voidWithdrawalAction(_previous: VoidWithdrawalState, formData: FormData): Promise<VoidWithdrawalState> {
  const admin = await requireAdmin();
  const withdrawalId = uuidSchema.safeParse(formData.get("withdrawal_id"));
  const reason = String(formData.get("alasan") ?? "").trim();
  if (!withdrawalId.success || reason.length === 0 || reason.length > 500) {
    return { error: "Alasan pembatalan wajib diisi (maksimal 500 karakter).", message: null };
  }

  const { data, error } = await createSupabaseServiceClient().rpc("admin_void_withdrawal", {
    p_admin_id: admin.id,
    p_withdrawal_id: withdrawalId.data,
    p_alasan: reason,
  });
  if (error) {
    const message = error.code === "P0002" ? "Transaksi pengambilan tidak ditemukan." :
      error.code === "42501" ? "Akses admin diperlukan." :
        "Pembatalan gagal disimpan. Coba lagi.";
    return { error: message, message: null };
  }
  revalidatePath("/admin/riwayat");
  revalidatePath("/admin/penyesuaian");
  const result = typeof data === "object" && data !== null ? data as { voided?: boolean } : {};
  return { error: null, message: result.voided ? "Pengambilan berhasil dibatalkan; stok sudah dikembalikan." : "Pengambilan ini sudah dibatalkan sebelumnya." };
}

export async function createAdjustmentAction(_previous: AdjustmentActionState, formData: FormData): Promise<AdjustmentActionState> {
  const admin = await requireAdmin();
  const rawQuantity = String(formData.get("jumlah") ?? "");
  const parsed = adjustmentInputSchema.safeParse({
    idempotency_key: formData.get("idempotency_key"),
    item_id: formData.get("item_id"),
    tanggal: formData.get("tanggal"),
    jumlah: /^-?\d+$/.test(rawQuantity) ? Number(rawQuantity) : Number.NaN,
    kategori: formData.get("kategori"),
    alasan: formData.get("alasan"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Periksa kembali data penyesuaian.", message: null, nextKey: null };
  }
  if (!isNotFutureDate(parsed.data.tanggal)) {
    return { error: "Tanggal penyesuaian tidak boleh di masa depan.", message: null, nextKey: null };
  }
  if (!adjustmentCategories.includes(parsed.data.kategori)) {
    return { error: "Kategori penyesuaian tidak valid.", message: null, nextKey: null };
  }

  const reason = `${parsed.data.kategori}: ${parsed.data.alasan}`;
  if (reason.length > 500) return { error: "Alasan maksimal 500 karakter termasuk kategori.", message: null, nextKey: null };
  const { data, error } = await createSupabaseServiceClient().rpc("admin_create_adjustment", {
    p_admin_id: admin.id,
    p_idempotency_key: parsed.data.idempotency_key,
    p_tanggal: parsed.data.tanggal,
    p_item_id: parsed.data.item_id,
    p_jumlah: parsed.data.jumlah,
    p_alasan: reason,
  });
  if (error) {
    const message = error.code === "23514" ? "Penyesuaian ditolak karena stok akan menjadi negatif." :
      error.code === "23503" ? "Barang tidak ditemukan atau sudah nonaktif." :
        error.code === "22007" ? "Tanggal penyesuaian tidak boleh di masa depan." :
          "Penyesuaian gagal disimpan. Coba lagi.";
    return { error: message, message: null, nextKey: null };
  }
  revalidatePath("/admin/penyesuaian");
  revalidatePath("/admin/barang");
  revalidatePath("/admin/riwayat");
  const result = typeof data === "object" && data !== null ? data as { duplicate?: boolean } : {};
  return {
    error: null,
    message: result.duplicate ? "Penyesuaian ini sudah tersimpan; tidak ada perubahan stok tambahan." : "Penyesuaian stok berhasil disimpan.",
    nextKey: randomUUID(),
  };
}
