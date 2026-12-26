import { describe, expect, it } from "vitest";
import { deleteItemErrorMessage } from "./delete-item";

describe("pesan hapus barang", () => {
  it("menyarankan nonaktifkan bila database menemukan transaksi", () => {
    expect(deleteItemErrorMessage("P0001")).toContain("Nonaktifkan barang");
    expect(deleteItemErrorMessage("P0001")).toContain("termasuk yang dibatalkan");
  });

  it("menangani barang yang sudah tidak ada", () => {
    expect(deleteItemErrorMessage("P0002")).toContain("tidak ditemukan");
  });

  it("menjelaskan bila fungsi migrasi belum tersedia", () => {
    expect(deleteItemErrorMessage("PGRST202")).toContain("Jalankan migrasi");
  });
});
