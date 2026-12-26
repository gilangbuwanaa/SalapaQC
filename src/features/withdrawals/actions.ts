"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/features/auth/require-admin";
import { createSupabaseServiceClient } from "@/lib/supabase/server";

export type VoidWithdrawalState = { error: string | null; message: string | null };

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
