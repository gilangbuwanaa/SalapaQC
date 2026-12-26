import { describe, expect, it } from "vitest";
import { adjustmentInputSchema, sanitizeHistorySearch } from "./adjustment-validation";

describe("adjustment validation", () => {
  const valid = {
    idempotency_key: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    item_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    tanggal: "2026-12-26",
    jumlah: -2,
    kategori: "Barang rusak",
    alasan: "Kemasan rusak saat pemeriksaan",
  };

  it("accepts signed nonzero whole numbers with a required reason", () => {
    expect(adjustmentInputSchema.safeParse(valid).success).toBe(true);
    expect(adjustmentInputSchema.safeParse({ ...valid, jumlah: 0 }).success).toBe(false);
    expect(adjustmentInputSchema.safeParse({ ...valid, alasan: "   " }).success).toBe(false);
    expect(adjustmentInputSchema.safeParse({ ...valid, jumlah: 1.5 }).success).toBe(false);
  });

  it("sanitizes history search input for name and NIK filters", () => {
    expect(sanitizeHistorySearch("Siti, 123% OR (x)!")).toBe("Siti 123 OR x");
    expect(sanitizeHistorySearch("  ")).toBe("");
  });
});
