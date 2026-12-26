import { createHmac, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getJakartaToday } from "../stock-in/validation";

const databaseLabel = process.env.SALAPAQC_TEST_DB_LABEL;
const supabaseUrl = process.env.SALAPAQC_TEST_SUPABASE_URL;
const publishableKey = process.env.SALAPAQC_TEST_SUPABASE_PUBLISHABLE_KEY;
const secretKey = process.env.SALAPAQC_TEST_SUPABASE_SECRET_KEY;
const adminId = process.env.SALAPAQC_TEST_ADMIN_ID;

if (!databaseLabel || !supabaseUrl || !publishableKey || !secretKey || !adminId) {
  throw new Error("Integration test requires SALAPAQC_TEST_DB_LABEL, SALAPAQC_TEST_SUPABASE_URL, SALAPAQC_TEST_SUPABASE_PUBLISHABLE_KEY, SALAPAQC_TEST_SUPABASE_SECRET_KEY, and SALAPAQC_TEST_ADMIN_ID in .env.integration.local.");
}
if (/production|prod/i.test(databaseLabel)) throw new Error("Integration test refuses a database labeled production/prod.");

type Fixture = { itemId: string; stockInId: string };
const fixtures: Fixture[] = [];
const rateHashes: string[] = [];
const service: SupabaseClient = createClient(supabaseUrl, secretKey, { auth: { autoRefreshToken: false, persistSession: false } });
const anon: SupabaseClient = createClient(supabaseUrl, publishableKey, { auth: { autoRefreshToken: false, persistSession: false } });

async function createStockFixture(quantity: number, date = getJakartaToday()): Promise<string> {
  const suffix = randomUUID();
  const { data: item, error: itemError } = await service.from("items").insert({ nama: `SalapaQC-ITEST-${suffix}`, satuan: "PCS", stok_minimum: 0, aktif: true }).select("id").single();
  if (itemError || !item) throw itemError ?? new Error("Unable to create test item.");
  const { data: stock, error: stockError } = await service.from("stock_in").insert({ tanggal: date, item_id: item.id, jumlah: quantity, keterangan: `SalapaQC-ITEST-${suffix}`, admin_id: adminId }).select("id").single();
  if (stockError || !stock) {
    await service.from("items").delete().eq("id", item.id);
    throw stockError ?? new Error("Unable to create test stock.");
  }
  fixtures.push({ itemId: item.id, stockInId: stock.id });
  return item.id;
}

async function submit(itemId: string, key: string, quantity: number) {
  return service.rpc("submit_withdrawals", {
    p_idempotency_key: key,
    p_tanggal: getJakartaToday(),
    p_bagian: "LAB",
    p_shift: 1,
    p_nama: "SalapaQC Integration Test",
    p_nik: "ITEST-ONLY",
    p_items: [{ item_id: itemId, jumlah: quantity }],
  });
}

describe(`Supabase integration (${databaseLabel})`, () => {
  beforeAll(async () => {
    const { data, error } = await service.from("admins").select("user_id").eq("user_id", adminId).maybeSingle();
    if (error || !data) throw new Error("SALAPAQC_TEST_ADMIN_ID must be a user in public.admins in the dedicated integration database.");
    const { error: columnError } = await service.from("adjustments").select("idempotency_key").limit(0);
    if (columnError) throw new Error("Apply Stage 5 migration to the dedicated integration database before running integration tests.");
    const [adjustmentProbe, voidProbe] = await Promise.all([
      service.rpc("admin_create_adjustment", { p_admin_id: null, p_idempotency_key: null, p_tanggal: null, p_item_id: null, p_jumlah: null, p_alasan: null }),
      service.rpc("admin_void_withdrawal", { p_admin_id: null, p_withdrawal_id: null, p_alasan: null }),
    ]);
    if (adjustmentProbe.error?.code !== "42501" || voidProbe.error?.code !== "42501") {
      throw new Error("Apply Stage 5 migration to the dedicated integration database before running integration tests.");
    }
    const [reportProbe, dashboardProbe] = await Promise.all([
      service.rpc("admin_inventory_report", { p_admin_id: null, p_from: null, p_to: null, p_item_id: null }),
      service.rpc("admin_dashboard_summary", { p_admin_id: null }),
    ]);
    if (reportProbe.error?.code !== "42501" || dashboardProbe.error?.code !== "42501") {
      throw new Error("Apply Stage 6 report and dashboard RPCs to the dedicated integration database before running integration tests.");
    }
  });

  afterAll(async () => {
    for (const fixture of fixtures) {
      const { data: rows } = await service.from("withdrawals").select("request_id").eq("item_id", fixture.itemId);
      const requestIds = [...new Set((rows ?? []).map((row) => row.request_id))];
      if (requestIds.length) await service.from("withdrawals").delete().in("request_id", requestIds);
      if (requestIds.length) await service.from("withdrawal_requests").delete().in("id", requestIds);
      await service.from("adjustments").delete().eq("item_id", fixture.itemId);
      await service.from("stock_in").delete().eq("id", fixture.stockInId);
      await service.from("items").delete().eq("id", fixture.itemId);
    }
    if (rateHashes.length) await service.from("public_withdrawal_rate_limits").delete().in("subject_hash", rateHashes);
  });

  it("serializes concurrent withdrawals so balance cannot become negative", async () => {
    const itemId = await createStockFixture(5);
    const [first, second] = await Promise.all([submit(itemId, randomUUID(), 4), submit(itemId, randomUUID(), 4)]);
    expect([first.error, second.error].filter((error) => !error)).toHaveLength(1);
    const { data: rows, error } = await service.from("withdrawals").select("jumlah").eq("item_id", itemId).is("voided_at", null);
    expect(error).toBeNull();
    expect(rows?.reduce((total, row) => total + row.jumlah, 0)).toBe(4);
  });

  it("stores one withdrawal when the same idempotency key is submitted twice", async () => {
    const itemId = await createStockFixture(5);
    const key = randomUUID();
    const first = await submit(itemId, key, 2);
    const second = await submit(itemId, key, 2);
    expect(first.error).toBeNull();
    expect(second.error).toBeNull();
    expect(second.data).toBe(first.data);
    const { count, error } = await service.from("withdrawals").select("id", { count: "exact", head: true }).eq("item_id", itemId);
    expect(error).toBeNull();
    expect(count).toBe(1);
  });

  it("requires an admin to cancel a withdrawal and returns stock only once", async () => {
    const itemId = await createStockFixture(5);
    const submitted = await submit(itemId, randomUUID(), 2);
    expect(submitted.error).toBeNull();
    const { data: withdrawal } = await service.from("withdrawals").select("id").eq("item_id", itemId).single();
    expect(withdrawal).toBeTruthy();
    const unauthorized = await service.rpc("admin_void_withdrawal", {
      p_admin_id: randomUUID(), p_withdrawal_id: withdrawal!.id, p_alasan: "Test access guard",
    });
    expect(unauthorized.error?.code).toBe("42501");

    const args = { p_admin_id: adminId, p_withdrawal_id: withdrawal!.id, p_alasan: "SalapaQC integration test" };
    const first = await service.rpc("admin_void_withdrawal", args);
    const second = await service.rpc("admin_void_withdrawal", args);
    expect(first.error).toBeNull();
    expect(second.error).toBeNull();
    expect((first.data as { voided: boolean }).voided).toBe(true);
    expect((second.data as { duplicate: boolean }).duplicate).toBe(true);
    const { data: catalog } = await service.rpc("public_available_items");
    const item = (catalog ?? []).find((entry: { id: string }) => entry.id === itemId);
    expect(item?.stok_tersedia).toBe(5);
  });

  it("keeps adjustment idempotent and rejects a change that would make stock negative", async () => {
    const itemId = await createStockFixture(5);
    const key = randomUUID();
    const args = {
      p_admin_id: adminId,
      p_idempotency_key: key,
      p_tanggal: new Date().toISOString().slice(0, 10),
      p_item_id: itemId,
      p_jumlah: -2,
      p_alasan: "Stock opname: SalapaQC integration test",
    };
    const first = await service.rpc("admin_create_adjustment", args);
    const duplicate = await service.rpc("admin_create_adjustment", args);
    expect(first.error).toBeNull();
    expect(duplicate.error).toBeNull();
    expect((duplicate.data as { duplicate: boolean }).duplicate).toBe(true);

    const negative = await service.rpc("admin_create_adjustment", { ...args, p_idempotency_key: randomUUID(), p_jumlah: -4 });
    expect(negative.error?.code).toBe("23514");
    const { count, error } = await service.from("adjustments").select("id", { count: "exact", head: true }).eq("item_id", itemId);
    expect(error).toBeNull();
    expect(count).toBe(1);
  });

  it("calculates period totals and excludes canceled movements in the database", async () => {
    const today = getJakartaToday();
    const itemId = await createStockFixture(20, today);
    const active = await submit(itemId, randomUUID(), 4);
    const canceled = await submit(itemId, randomUUID(), 2);
    expect(active.error).toBeNull();
    expect(canceled.error).toBeNull();
    const { data: withdrawals } = await service.from("withdrawals").select("id, request_id").eq("item_id", itemId);
    const toCancel = withdrawals?.find((row) => row.request_id === canceled.data);
    expect(toCancel).toBeTruthy();
    const voided = await service.rpc("admin_void_withdrawal", { p_admin_id: adminId, p_withdrawal_id: toCancel!.id, p_alasan: "SalapaQC integration test" });
    expect(voided.error).toBeNull();
    const adjustment = await service.rpc("admin_create_adjustment", {
      p_admin_id: adminId,
      p_idempotency_key: randomUUID(),
      p_tanggal: today,
      p_item_id: itemId,
      p_jumlah: 3,
      p_alasan: "Stock opname: SalapaQC integration test",
    });
    expect(adjustment.error).toBeNull();

    const { data: report, error } = await service.rpc("admin_inventory_report", {
      p_admin_id: adminId, p_from: today, p_to: today, p_item_id: itemId,
    });
    expect(error).toBeNull();
    const result = report as { items: Array<Record<string, unknown>>; per_bagian: Array<Record<string, unknown>>; per_shift: Array<Record<string, unknown>> };
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({ stok_awal: 0, masuk: 20, keluar: 4, penyesuaian: 3, stok_akhir: 19, status: "Aman" });
    expect(result.per_bagian.reduce((total, row) => total + Number(row.keluar), 0)).toBe(4);
    expect(result.per_shift.reduce((total, row) => total + Number(row.keluar), 0)).toBe(4);

    const dashboard = await service.rpc("admin_dashboard_summary", { p_admin_id: adminId });
    expect(dashboard.error).toBeNull();
    expect(Number((dashboard.data as Record<string, unknown>).transaksi_hari_ini)).toBeGreaterThanOrEqual(3);
  });

  it("keeps employee details unavailable to the public role and public catalog limited", async () => {
    const catalog = await anon.rpc("public_available_items");
    expect(catalog.error).not.toBeNull();
    const privateRows = await anon.from("withdrawals").select("nama,nik").limit(1);
    expect(privateRows.error).not.toBeNull();
  });

  it("enforces one shared rate limit after sixty attempts", async () => {
    const subjectHash = createHmac("sha256", secretKey).update(`public-withdrawal:SalapaQC-ITEST-${randomUUID()}`).digest("hex");
    rateHashes.push(subjectHash);
    for (let index = 0; index < 60; index += 1) {
      const { data, error } = await service.rpc("consume_public_withdrawal_rate_limit", { p_subject_hash: subjectHash });
      expect(error).toBeNull();
      expect(data).toBe(true);
    }
    const { data, error } = await service.rpc("consume_public_withdrawal_rate_limit", { p_subject_hash: subjectHash });
    expect(error).toBeNull();
    expect(data).toBe(false);
  });
});
