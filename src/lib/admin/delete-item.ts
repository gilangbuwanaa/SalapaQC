export function deleteItemErrorMessage(code: string): string {
  if (code === "PGRST202" || code === "42883") {
    return "Fitur hapus belum tersedia di database. Jalankan migrasi Tahap hapus barang.";
  }
  if (code === "P0001") {
    return "Barang ini memiliki transaksi, termasuk yang dibatalkan. Nonaktifkan barang agar riwayat tetap tersimpan.";
  }
  if (code === "P0002") return "Barang tidak ditemukan atau sudah dihapus.";
  return "Barang gagal dihapus. Coba lagi.";
}
