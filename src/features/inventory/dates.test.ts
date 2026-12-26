import { describe, expect, it } from "vitest";
import { getJakartaToday, isNotFutureDate } from "./dates";

describe("validasi tanggal Asia/Jakarta", () => {
  it("menggunakan tanggal lokal Jakarta untuk hari ini", () => {
    expect(getJakartaToday(new Date("2026-12-26T17:30:00.000Z"))).toBe("2026-12-27");
  });

  it("menolak tanggal masa depan", () => {
    expect(isNotFutureDate("2026-12-27", "2026-12-26")).toBe(false);
  });
});
