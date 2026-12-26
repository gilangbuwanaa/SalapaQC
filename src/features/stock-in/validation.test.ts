import { describe, expect, it } from "vitest";
import { parseSpreadsheetDate, stockInRowsSchema } from "./validation";

describe("validasi barang masuk", () => {
  it("memvalidasi tanggal spreadsheet dan menolak tanggal kalender yang tidak valid", () => {
    expect(parseSpreadsheetDate("2026-02-30")).toBeNull();
    expect(parseSpreadsheetDate("2026-12-26")).toBe("2026-12-26");
  });

  it("memvalidasi seluruh batch bersama agar satu baris salah membatalkan batch", () => {
    const valid = { item_id: "00000000-0000-4000-8000-000000000001", jumlah: 4, keterangan: "" };
    expect(stockInRowsSchema.safeParse([valid, { ...valid, jumlah: 0 }]).success).toBe(false);
    expect(stockInRowsSchema.safeParse([valid]).success).toBe(true);
  });
});
