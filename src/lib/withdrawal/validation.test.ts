import { describe, expect, it } from "vitest";
import { isPublicWithdrawalDateAllowed, publicItemDto, withdrawalPayloadSchema } from "./validation";

describe("public withdrawal validation", () => {
  it("allows only Jakarta today or yesterday", () => {
    expect(isPublicWithdrawalDateAllowed("2026-12-26", "2026-12-26")).toBe(true);
    expect(isPublicWithdrawalDateAllowed("2026-12-25", "2026-12-26")).toBe(true);
    expect(isPublicWithdrawalDateAllowed("2026-12-24", "2026-12-26")).toBe(false);
    expect(isPublicWithdrawalDateAllowed("2026-12-27", "2026-12-26")).toBe(false);
  });

  it("rejects duplicate items and malformed payloads", () => {
    const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const parsed = withdrawalPayloadSchema.safeParse({ idempotency_key: id, tanggal: "2026-12-26", bagian: "LAB", shift: 1, nama: "Test", nik: "1", items: [{ item_id: id, jumlah: 1 }, { item_id: id, jumlah: 2 }] });
    expect(parsed.success).toBe(false);
  });

  it("returns only the public item allowlist", () => {
    expect(publicItemDto({ id: "x", nama: "Pulpen", satuan: "PCS", stok_tersedia: 4, nama_pengambil: "Private", nik: "123" })).toEqual({ id: "x", nama: "Pulpen", satuan: "PCS", stok_tersedia: 4 });
  });
});
