import { randomUUID } from "node:crypto";
import { AdjustmentForm } from "@/features/adjustments/components/adjustment-form";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/features/auth/require-admin";
import { getJakartaToday } from "@/features/inventory/dates";

export default async function AdjustmentsPage() {
  await requireAdmin();
  const client = createSupabaseServiceClient();
  const [itemsResult, historyResult] = await Promise.all([
    client.from("items").select("id, nama, satuan").eq("aktif", true).order("nama"),
    client.from("adjustments")
      .select("id, tanggal, item_id, jumlah, alasan, created_at, voided_at, void_reason, items(nama, satuan)", { count: "exact" })
      .order("tanggal", { ascending: false }).order("created_at", { ascending: false }).order("id", { ascending: false })
      .range(0, 49),
  ]);
  if (itemsResult.error || historyResult.error) throw new Error("Data penyesuaian stok tidak dapat dimuat.");
  const items = itemsResult.data ?? [];
  const history = historyResult.data ?? [];

  return (
    <div className="admin-page">
      <header className="page-heading">
        <div><p className="eyebrow">PERSEDIAAN</p><h1>Penyesuaian Stok</h1><p className="muted">Catat hasil stock opname atau perubahan karena barang rusak dan hilang.</p></div>
        <span className="count-pill">{items.length} barang aktif</span>
      </header>
      <section className="admin-panel" aria-labelledby="adjustment-form-heading">
        <div className="section-heading"><div><h2 id="adjustment-form-heading">Buat penyesuaian</h2><p>Angka positif menambah stok; angka negatif mengurangi stok. Stok tidak boleh menjadi minus.</p></div></div>
        <AdjustmentForm items={items} today={getJakartaToday()} initialKey={randomUUID()} />
      </section>
      <section className="admin-panel" aria-labelledby="adjustment-history-heading">
        <div className="section-heading"><div><h2 id="adjustment-history-heading">Riwayat penyesuaian</h2><p>Menampilkan 50 perubahan terbaru.</p></div><span className="count-pill">{historyResult.count ?? 0} transaksi</span></div>
        {history.length === 0 ? <p className="empty-state">Belum ada penyesuaian stok.</p> : <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Tanggal</th><th>Barang</th><th>Perubahan</th><th>Alasan</th><th>Status</th></tr></thead>
            <tbody>{history.map((entry) => {
              const item = Array.isArray(entry.items) ? entry.items[0] : entry.items;
              return <tr key={entry.id}>
                <td>{entry.tanggal}<small>{new Date(entry.created_at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}</small></td>
                <td>{item?.nama ?? "Barang tidak ditemukan"}<small>{item?.satuan ?? ""}</small></td>
                <td className={entry.jumlah > 0 ? "stock-positive" : "stock-negative"}>{entry.jumlah > 0 ? "+" : ""}{entry.jumlah}</td>
                <td>{entry.alasan}</td>
                <td>{entry.voided_at ? <><span className="status-chip status-inactive">Dibatalkan</span>{entry.void_reason && <small>Alasan: {entry.void_reason}</small>}</> : <span className="status-chip status-active">Aktif</span>}</td>
              </tr>;
            })}</tbody>
          </table>
        </div>}
      </section>
    </div>
  );
}
