"use server";

import { createHash, randomUUID } from "node:crypto";
import ExcelJS from "exceljs";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/features/auth/require-admin";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { parseSpreadsheetDate, stockInRowsSchema } from "@/features/stock-in/validation";
import { getJakartaToday, isNotFutureDate } from "@/features/inventory/dates";

const maxImportBytes = 2 * 1024 * 1024;
const headers = ["tanggal", "nama_barang", "jumlah", "keterangan"] as const;
const uuidSchema = z.uuid();

export type StockInPreviewRow = {
  excelRow: number;
  tanggal: string;
  item_id: string;
  nama_barang: string;
  jumlah: number;
  keterangan: string;
};

export type StockInPreviewState = {
  fileName: string | null;
  fileHash: string | null;
  idempotencyKey: string | null;
  rows: StockInPreviewRow[];
  errors: Array<{ row: number; message: string }>;
  error: string | null;
};

export type StockInActionState = {
  error: string | null;
  message: string | null;
  nextKey: string | null;
};

export type CancelStockInState = { error: string | null; message: string | null };

const emptyPreview: StockInPreviewState = {
  fileName: null,
  fileHash: null,
  idempotencyKey: null,
  rows: [],
  errors: [],
  error: null,
};

function cellText(cell: ExcelJS.Cell): string {
  const value = cell.value;
  if (value === null || value === undefined || value instanceof Date) return "";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value).trim();
  return "";
}

function parsePositiveInteger(value: unknown): number | null {
  if (typeof value === "number") return Number.isSafeInteger(value) && value > 0 ? value : null;
  if (typeof value === "string" && /^[1-9]\d*$/.test(value.trim())) {
    const parsed = Number(value.trim());
    return Number.isSafeInteger(parsed) ? parsed : null;
  }
  return null;
}

function readDateCell(cell: ExcelJS.Cell): string | null {
  if (cell.value instanceof Date) return parseSpreadsheetDate(cell.value);
  if (typeof cell.value === "number") return parseSpreadsheetDate(cell.value);
  return parseSpreadsheetDate(cellText(cell));
}

export async function previewStockInFileAction(
  _previous: StockInPreviewState,
  formData: FormData,
): Promise<StockInPreviewState> {
  await requireAdmin();
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ...emptyPreview, error: "Pilih file .xlsx terlebih dahulu." };
  if (!file.name.toLowerCase().endsWith(".xlsx")) return { ...emptyPreview, error: "File harus berformat .xlsx." };
  if (file.size > maxImportBytes) return { ...emptyPreview, error: "Ukuran file maksimal 2 MB." };

  try {
    const fileBuffer = Buffer.from(await file.arrayBuffer());
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(fileBuffer as unknown as Parameters<typeof workbook.xlsx.load>[0]);
    const worksheet = workbook.worksheets[0];
    if (!worksheet) return { ...emptyPreview, error: "Worksheet tidak ditemukan." };

    const headerMap = new Map<string, number>();
    worksheet.getRow(1).eachCell((cell, column) => headerMap.set(cellText(cell).toLowerCase(), column));
    if (headers.some((name) => !headerMap.has(name))) {
      return { ...emptyPreview, error: "Header harus berisi tanggal, nama_barang, jumlah, dan keterangan." };
    }

    const client = createSupabaseServiceClient();
    const { data: activeItems, error: itemsError } = await client
      .from("items")
      .select("id, nama, satuan")
      .eq("aktif", true)
      .order("nama");
    if (itemsError) return { ...emptyPreview, error: "Daftar barang aktif tidak dapat dimuat." };
    const itemByName = new Map((activeItems ?? []).map((item) => [item.nama.trim().toLocaleLowerCase("id-ID"), item]));

    const today = getJakartaToday();
    const rows: StockInPreviewRow[] = [];
    const errors: Array<{ row: number; message: string }> = [];
    let seenRows = 0;
    for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber += 1) {
      const row = worksheet.getRow(rowNumber);
      const raw = Object.fromEntries(headers.map((name) => [name, row.getCell(headerMap.get(name)!).value]));
      if (Object.values(raw).every((value) => value === null || value === undefined || value === "")) continue;
      seenRows += 1;
      if (seenRows > 1000) return { ...emptyPreview, error: "Maksimal 1.000 baris data per file." };

      const tanggal = readDateCell(row.getCell(headerMap.get("tanggal")!));
      const namaBarang = cellText(row.getCell(headerMap.get("nama_barang")!));
      const jumlah = parsePositiveInteger(row.getCell(headerMap.get("jumlah")!).value);
      const keterangan = cellText(row.getCell(headerMap.get("keterangan")!));
      const item = itemByName.get(namaBarang.toLocaleLowerCase("id-ID"));
      const rowIssues: string[] = [];
      if (!tanggal) rowIssues.push("Tanggal harus berupa tanggal kalender yang valid.");
      else if (!isNotFutureDate(tanggal, today)) rowIssues.push("Tanggal tidak boleh di masa depan (Asia/Jakarta).");
      if (!namaBarang) rowIssues.push("Nama barang wajib diisi.");
      else if (!item) rowIssues.push("Nama barang tidak ditemukan atau tidak aktif.");
      if (jumlah === null) rowIssues.push("Jumlah harus bilangan bulat lebih besar dari nol.");
      if (keterangan.length > 500) rowIssues.push("Keterangan maksimal 500 karakter.");
      if (rowIssues.length > 0 || !tanggal || !item || jumlah === null) {
        errors.push({ row: rowNumber, message: rowIssues.join(" ") });
        continue;
      }
      rows.push({ excelRow: rowNumber, tanggal, item_id: item.id, nama_barang: item.nama, jumlah, keterangan });
    }

    if (seenRows === 0) return { ...emptyPreview, error: "File tidak memiliki baris data." };
    return {
      fileName: file.name,
      fileHash: createHash("sha256").update(fileBuffer).digest("hex"),
      idempotencyKey: randomUUID(),
      rows,
      errors,
      error: null,
    };
  } catch {
    return { ...emptyPreview, error: "File tidak dapat dibaca. Pastikan file .xlsx valid." };
  }
}

const importedStockInRowSchema = z.object({
  tanggal: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  item_id: z.uuid(),
  jumlah: z.number().int().positive(),
  keterangan: z.string().max(500),
});

function stockInResult(data: unknown): { inserted: number; duplicate: boolean } | null {
  if (typeof data !== "object" || data === null || !("inserted" in data) || !("duplicate" in data)) return null;
  const result = data as { inserted: unknown; duplicate: unknown };
  if (typeof result.inserted !== "number" || typeof result.duplicate !== "boolean") return null;
  return { inserted: result.inserted, duplicate: result.duplicate };
}

export async function confirmStockInImportAction(
  _previous: StockInActionState,
  formData: FormData,
): Promise<StockInActionState> {
  const admin = await requireAdmin();
  const fileHash = String(formData.get("file_hash") ?? "");
  const idempotencyKey = uuidSchema.safeParse(formData.get("idempotency_key"));
  let rawRows: unknown;
  try {
    rawRows = JSON.parse(String(formData.get("rows") ?? ""));
  } catch {
    return { error: "Pratinjau impor tidak valid. Unggah ulang file.", message: null, nextKey: null };
  }
  const rows = z.array(importedStockInRowSchema).min(1).max(1000).safeParse(rawRows);
  if (!/^[0-9a-f]{64}$/.test(fileHash) || !idempotencyKey.success || !rows.success) {
    return { error: "Data pratinjau tidak valid. Unggah ulang file.", message: null, nextKey: null };
  }
  if (rows.data.some((row) => !isNotFutureDate(row.tanggal))) {
    return { error: "Impor ditolak karena ada tanggal masa depan.", message: null, nextKey: null };
  }

  const { data, error } = await createSupabaseServiceClient().rpc("admin_stock_in_batch", {
    p_admin_id: admin.id,
    p_idempotency_key: idempotencyKey.data,
    p_file_sha256: fileHash,
    p_tanggal: null,
    p_rows: rows.data,
  });
  if (error) {
    const message = error.code === "22007" ? "Tanggal tidak boleh di masa depan." :
      error.code === "23503" ? "Ada barang yang sudah tidak aktif. Unggah ulang file untuk memperbarui pratinjau." :
        "Impor gagal. Pastikan migrasi barang masuk Tahap 3 sudah dijalankan.";
    return { error: message, message: null, nextKey: null };
  }
  const result = stockInResult(data);
  if (!result) return { error: "Hasil impor tidak dapat dibaca.", message: null, nextKey: null };
  revalidatePath("/admin/barang-masuk");
  return {
    error: null,
    message: result.duplicate
      ? "File ini sudah pernah diimpor. Tidak ada transaksi baru yang dibuat."
      : `${result.inserted} baris barang masuk berhasil disimpan.`,
    nextKey: randomUUID(),
  };
}

export async function submitStockInBatchAction(
  _previous: StockInActionState,
  formData: FormData,
): Promise<StockInActionState> {
  const admin = await requireAdmin();
  const idempotencyKey = uuidSchema.safeParse(formData.get("idempotency_key"));
  const tanggal = String(formData.get("tanggal") ?? "");
  let rawRows: unknown;
  try {
    rawRows = JSON.parse(String(formData.get("rows") ?? ""));
  } catch {
    return { error: "Baris barang masuk tidak valid.", message: null, nextKey: null };
  }
  const rows = stockInRowsSchema.safeParse(rawRows);
  if (!idempotencyKey.success || !rows.success || !/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
    return { error: "Periksa tanggal, barang, dan jumlah pada seluruh baris.", message: null, nextKey: null };
  }
  if (!isNotFutureDate(tanggal)) return { error: "Tanggal tidak boleh di masa depan (Asia/Jakarta).", message: null, nextKey: null };

  const { data, error } = await createSupabaseServiceClient().rpc("admin_stock_in_batch", {
    p_admin_id: admin.id,
    p_idempotency_key: idempotencyKey.data,
    p_file_sha256: null,
    p_tanggal: tanggal,
    p_rows: rows.data,
  });
  if (error) {
    const message = error.code === "22007" ? "Tanggal tidak boleh di masa depan." :
      error.code === "23503" ? "Salah satu barang tidak ditemukan atau sudah nonaktif." :
        "Seluruh batch gagal disimpan. Periksa datanya dan coba lagi.";
    return { error: message, message: null, nextKey: null };
  }
  const result = stockInResult(data);
  if (!result) return { error: "Hasil penyimpanan tidak dapat dibaca.", message: null, nextKey: null };
  revalidatePath("/admin/barang-masuk");
  return {
    error: null,
    message: result.duplicate ? "Batch ini sudah pernah disimpan." : `${result.inserted} baris barang masuk berhasil disimpan.`,
    nextKey: randomUUID(),
  };
}

export async function cancelStockInAction(
  _previous: CancelStockInState,
  formData: FormData,
): Promise<CancelStockInState> {
  const admin = await requireAdmin();
  const id = uuidSchema.safeParse(formData.get("id"));
  const reason = String(formData.get("alasan") ?? "").trim();
  if (!id.success || reason.length === 0 || reason.length > 500) {
    return { error: "Alasan pembatalan wajib diisi (maksimal 500 karakter).", message: null };
  }

  const { data, error } = await createSupabaseServiceClient().rpc("admin_void_stock_in", {
    p_admin_id: admin.id,
    p_stock_in_id: id.data,
    p_alasan: reason,
  });
  if (error) {
    const message = error.code === "23514" ? "Pembatalan ditolak karena stok akan menjadi negatif." :
      error.code === "P0002" ? "Transaksi tidak ditemukan." :
        "Pembatalan gagal. Pastikan migrasi barang masuk Tahap 3 sudah dijalankan.";
    return { error: message, message: null };
  }
  const result = typeof data === "object" && data !== null ? data as { voided?: boolean } : {};
  revalidatePath("/admin/barang-masuk");
  return { error: null, message: result.voided ? "Barang masuk berhasil dibatalkan." : "Transaksi ini sudah dibatalkan." };
}
