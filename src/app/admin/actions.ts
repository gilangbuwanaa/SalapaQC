"use server";

import ExcelJS from "exceljs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin/require-admin";
import { deleteItemErrorMessage } from "@/lib/admin/delete-item";
import { ITEM_UNITS, itemInputSchema } from "@/lib/admin/item-input";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { createSupabaseSessionClient } from "@/lib/supabase/session";

export type LoginActionState = { error: string | null };
export type ImportActionState = {
  summary: { successCount: number; errors: Array<{ row: number; message: string }> } | null;
  error: string | null;
};
export type DeleteItemActionState = { error: string | null; message: string | null };

const loginSchema = z.object({ email: z.email(), password: z.string().min(1) });
const itemIdSchema = z.uuid();
const maxImportBytes = 2 * 1024 * 1024;

export async function loginAction(
  _previous: LoginActionState,
  formData: FormData,
): Promise<LoginActionState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: "Masukkan email dan kata sandi yang valid." };

  const authClient = await createSupabaseSessionClient();
  const { data, error } = await authClient.auth.signInWithPassword(parsed.data);
  if (error || !data.user) return { error: "Email atau kata sandi salah, atau akun belum memiliki akses admin." };

  const adminClient = createSupabaseServiceClient();
  const { data: membership, error: membershipError } = await adminClient
    .from("admins")
    .select("user_id")
    .eq("user_id", data.user.id)
    .maybeSingle();

  if (membershipError || !membership) {
    await authClient.auth.signOut();
    return { error: "Email atau kata sandi salah, atau akun belum memiliki akses admin." };
  }

  redirect("/admin/barang");
}

export async function logoutAction() {
  const authClient = await createSupabaseSessionClient();
  await authClient.auth.signOut();
  redirect("/admin/login");
}

function readItemForm(formData: FormData) {
  const stokMinimumText = String(formData.get("stok_minimum") ?? "0");
  const stok_minimum = Number(stokMinimumText);
  return itemInputSchema.safeParse({
    nama: formData.get("nama"),
    satuan: formData.get("satuan"),
    stok_minimum,
  });
}

function itemsPath(result: string): never {
  redirect(`/admin/barang?hasil=${encodeURIComponent(result)}`);
}

export async function createItemAction(formData: FormData) {
  await requireAdmin();
  const parsed = readItemForm(formData);
  if (!parsed.success) itemsPath("invalid");

  const client = createSupabaseServiceClient();
  const { error } = await client.from("items").insert({ ...parsed.data, aktif: true });
  if (error?.code === "23505") itemsPath("duplicate");
  if (error) itemsPath("failed");
  revalidatePath("/admin/barang");
  itemsPath("created");
}

async function itemHasTransactions(itemId: string) {
  const client = createSupabaseServiceClient();
  const checks = await Promise.all([
    client.from("stock_in").select("id").eq("item_id", itemId).limit(1),
    client.from("withdrawals").select("id").eq("item_id", itemId).limit(1),
    client.from("adjustments").select("id").eq("item_id", itemId).limit(1),
  ]);
  const firstError = checks.find((result) => result.error)?.error;
  if (firstError) throw firstError;
  return checks.some((result) => result.data && result.data.length > 0);
}

export async function updateItemAction(formData: FormData) {
  await requireAdmin();
  const itemId = itemIdSchema.safeParse(formData.get("id"));
  const parsed = readItemForm(formData);
  if (!itemId.success || !parsed.success) itemsPath("invalid");

  const client = createSupabaseServiceClient();
  const { data: current, error: readError } = await client
    .from("items")
    .select("satuan")
    .eq("id", itemId.data)
    .maybeSingle();
  if (readError || !current) itemsPath("failed");
  if (current.satuan !== parsed.data.satuan && await itemHasTransactions(itemId.data)) {
    itemsPath("unit-locked");
  }

  const { error } = await client.from("items").update(parsed.data).eq("id", itemId.data);
  if (error?.code === "23505") itemsPath("duplicate");
  if (error) itemsPath("failed");
  revalidatePath("/admin/barang");
  itemsPath("updated");
}

export async function setItemActiveAction(formData: FormData) {
  await requireAdmin();
  const itemId = itemIdSchema.safeParse(formData.get("id"));
  const active = String(formData.get("aktif")) === "true";
  if (!itemId.success) itemsPath("invalid");

  const { error } = await createSupabaseServiceClient()
    .from("items")
    .update({ aktif: active })
    .eq("id", itemId.data);
  if (error) itemsPath("failed");
  revalidatePath("/admin/barang");
  itemsPath(active ? "activated" : "deactivated");
}

export async function deleteItemAction(
  _previous: DeleteItemActionState,
  formData: FormData,
): Promise<DeleteItemActionState> {
  const admin = await requireAdmin();
  const itemId = itemIdSchema.safeParse(formData.get("id"));
  if (!itemId.success) return { error: "Identitas barang tidak valid.", message: null };

  const { error } = await createSupabaseServiceClient().rpc("admin_delete_item", {
    p_admin_id: admin.id,
    p_item_id: itemId.data,
  });
  if (error) {
    if (error.code === "42501") return { error: "Akses admin diperlukan.", message: null };
    return { error: deleteItemErrorMessage(error.code), message: null };
  }
  revalidatePath("/admin/barang");
  return { error: null, message: "Barang berhasil dihapus." };
}

function cellString(cell: ExcelJS.Cell): string {
  const value = cell.value;
  if (value === null || value === undefined) return "";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value).trim();
  }
  return "";
}

function optionalWholeNumber(value: string): number | null {
  if (value === "") return 0;
  if (!/^(0|[1-9]\d*)$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export async function importItemsAction(
  _previous: ImportActionState,
  formData: FormData,
): Promise<ImportActionState> {
  const admin = await requireAdmin();
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { summary: null, error: "Pilih file .xlsx terlebih dahulu." };
  if (!file.name.toLowerCase().endsWith(".xlsx")) return { summary: null, error: "File harus berformat .xlsx." };
  if (file.size > maxImportBytes) return { summary: null, error: "Ukuran file maksimal 2 MB." };

  try {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(Buffer.from(await file.arrayBuffer()) as unknown as Parameters<typeof workbook.xlsx.load>[0]);
    const worksheet = workbook.worksheets[0];
    if (!worksheet) return { summary: null, error: "Worksheet tidak ditemukan." };

    const headerNames = ["nama", "satuan", "stok_minimum", "stok_awal"];
    const headerMap = new Map<string, number>();
    worksheet.getRow(1).eachCell((cell, column) => {
      headerMap.set(cellString(cell).toLowerCase(), column);
    });
    if (headerNames.some((name) => !headerMap.has(name))) {
      return { summary: null, error: "Header harus berisi nama, satuan, stok_minimum, dan stok_awal." };
    }

    const rows: Array<{
      nama: string;
      satuan: (typeof ITEM_UNITS)[number];
      stok_minimum: number;
      stok_awal: number;
      excel_row: number;
    }> = [];
    const rowErrors: Array<{ row: number; message: string }> = [];
    for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber += 1) {
      const row = worksheet.getRow(rowNumber);
      const values = Object.fromEntries(headerNames.map((name) => [name, cellString(row.getCell(headerMap.get(name)!))]));
      if (Object.values(values).every((value) => value === "")) continue;
      if (rows.length + rowErrors.length >= 1000) {
        return { summary: null, error: "Maksimal 1.000 baris data per file." };
      }

      const unit = values.satuan.toUpperCase();
      const minStock = optionalWholeNumber(values.stok_minimum);
      const openingStock = optionalWholeNumber(values.stok_awal);
      const parsedItem = itemInputSchema.safeParse({ nama: values.nama, satuan: unit, stok_minimum: minStock });
      if (!parsedItem.success || !ITEM_UNITS.includes(unit as (typeof ITEM_UNITS)[number]) || openingStock === null) {
        rowErrors.push({ row: rowNumber, message: "Periksa nama, satuan, stok_minimum, dan stok_awal. Jumlah harus bilangan bulat tidak negatif." });
        continue;
      }
      rows.push({ ...parsedItem.data, stok_awal: openingStock, excel_row: rowNumber });
    }

    if (rows.length === 0 && rowErrors.length === 0) {
      return { summary: null, error: "File tidak memiliki baris barang." };
    }

    const client = createSupabaseServiceClient();
    const { data, error } = await client.rpc("admin_import_items", {
      p_admin_id: admin.id,
      p_rows: rows.map(({ nama, satuan, stok_minimum, stok_awal }) => ({ nama, satuan, stok_minimum, stok_awal })),
    });
    if (error) return { summary: null, error: "Impor gagal. Pastikan migrasi impor Tahap 2 sudah dijalankan." };

    const rpcRows = Array.isArray(data) ? data as Array<{ row: number; ok: boolean; message?: string }> : [];
    const errors = [
      ...rowErrors,
      ...rpcRows.filter((result) => !result.ok).map((result) => ({
        row: rows[result.row - 1]?.excel_row ?? result.row + 1,
        message: result.message ?? "Baris tidak dapat disimpan.",
      })),
    ].sort((a, b) => a.row - b.row);
    const successCount = rpcRows.filter((result) => result.ok).length;
    revalidatePath("/admin/barang");
    return { summary: { successCount, errors }, error: null };
  } catch {
    return { summary: null, error: "File tidak dapat dibaca. Pastikan file .xlsx valid." };
  }
}
