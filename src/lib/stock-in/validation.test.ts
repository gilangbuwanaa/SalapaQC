import { describe, expect, it } from "vitest";
import { getJakartaToday, isNotFutureDate, parseSpreadsheetDate, stockInRowsSchema } from "./validation";

describe("validasi barang masuk", () => {
  it("menggunakan tanggal Asia/Jakarta untuk hari ini", () => {
    expect(getJakartaToday(new Date("2026-12-26T17:30:00.000Z"))).toBe("2026-12-27");
  });

  it("menolak tanggal masa depan dan format tanggal kalender yang tidak valid", () => {
    expect(isNotFutureDate("2026-12-27", "2026-12-26")).toBe(false);
    expect(parseSpreadsheetDate("2026-02-30")).toBeNull();
    expect(parseSpreadsheetDate("2026-12-26")).toBe("2026-12-26");
  });

  it("memvalidasi seluruh batch bersama agar satu baris salah membatalkan batch", () => {
    const valid = { item_id: "00000000-0000-4000-8000-000000000001", jumlah: 4, keterangan: "" };
    expect(stockInRowsSchema.safeParse([valid, { ...valid, jumlah: 0 }]).success).toBe(false);
    expect(stockInRowsSchema.safeParse([valid]).success).toBe(true);
  });
});
