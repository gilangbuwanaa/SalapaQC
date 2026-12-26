import { createHmac } from "node:crypto";
import { NextResponse } from "next/server";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { getJakartaToday } from "@/features/inventory/dates";
import { isPublicWithdrawalDateAllowed, withdrawalPayloadSchema } from "@/features/withdrawals/validation";

export const runtime = "nodejs";

function clientIp(request: Request): string | null {
  // Vercel overwrites these headers at its edge, so clients cannot choose the limiter subject.
  return request.headers.get("x-vercel-forwarded-for")?.trim() || request.headers.get("x-forwarded-for")?.trim() || request.headers.get("x-real-ip")?.trim() || null;
}

function errorResponse(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const ip = clientIp(request);
  if (!ip) return errorResponse("Permintaan tidak dapat diverifikasi. Coba lagi.", 400);

  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) return errorResponse("Layanan belum siap.", 503);
  const subjectHash = createHmac("sha256", secret).update(`public-withdrawal:${ip}`).digest("hex");
  const supabase = createSupabaseServiceClient();
  const { data: allowed, error: limitError } = await supabase.rpc("consume_public_withdrawal_rate_limit", { p_subject_hash: subjectHash });
  if (limitError) return errorResponse("Layanan sementara tidak tersedia.", 503);
  if (!allowed) {
    return NextResponse.json(
      { error: "Batas 60 permintaan dari jaringan ini dalam 10 menit sudah tercapai. Tunggu hingga periode 10 menit berakhir sebelum mengirim lagi." },
      { status: 429, headers: { "Cache-Control": "private, no-store", "Retry-After": "600" } },
    );
  }

  let body: unknown;
  try { body = await request.json(); } catch { return errorResponse("Data pengambilan tidak valid.", 400); }
  const parsed = withdrawalPayloadSchema.safeParse(body);
  if (!parsed.success) return errorResponse(parsed.error.issues[0]?.message ?? "Data pengambilan tidak valid.", 400);
  const payload = parsed.data;
  if (payload.website) return errorResponse("Pengambilan tidak dapat diproses.", 400);
  if (!isPublicWithdrawalDateAllowed(payload.tanggal, getJakartaToday())) return errorResponse("Tanggal hanya boleh hari ini atau kemarin.", 400);

  const { data: requestId, error } = await supabase.rpc("submit_withdrawals", {
    p_idempotency_key: payload.idempotency_key,
    p_tanggal: payload.tanggal,
    p_bagian: payload.bagian,
    p_shift: payload.shift,
    p_nama: payload.nama,
    p_nik: payload.nik,
    p_items: payload.items,
  });
  if (error || !requestId) {
    const message = "Pengambilan gagal disimpan. Coba lagi atau hubungi admin.";
    if (error?.code === "23514") return errorResponse("Stok tidak mencukupi untuk salah satu barang. Perbarui daftar barang lalu coba lagi.", 409);
    if (error?.code === "22007") return errorResponse("Tanggal hanya boleh hari ini atau kemarin.", 400);
    if (error?.code === "23503") return errorResponse("Ada barang yang sudah tidak aktif. Perbarui daftar barang.", 409);
    if (error?.code === "22023") return errorResponse("Data pengambilan tidak valid.", 400);
    return errorResponse(message, 503);
  }

  const { data: rows, error: receiptError } = await supabase
    .from("withdrawals")
    .select("jumlah, items ( nama, satuan )")
    .eq("request_id", requestId)
    .order("created_at", { ascending: true });
  if (receiptError) return errorResponse("Pengambilan tersimpan, tetapi bukti tidak dapat dimuat. Hubungi admin.", 200);
  const receipt = (rows ?? []).map((row) => {
    const item = Array.isArray(row.items) ? row.items[0] : row.items;
    return { nama: item?.nama ?? "Barang", satuan: item?.satuan ?? "", jumlah: row.jumlah };
  });
  return NextResponse.json({ ok: true, receipt }, { headers: { "Cache-Control": "private, no-store" } });
}
