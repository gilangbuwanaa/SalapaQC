import Link from "next/link";
import { getInventoryReport } from "@/features/reports/data";
import { parseReportFilters } from "@/features/reports/filters";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/features/auth/require-admin";
import { getJakartaToday } from "@/features/inventory/dates";

type SearchParams = { dari?: string; sampai?: string; barang?: string };

export default async function InventoryReportPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const admin = await requireAdmin();
  const params = await searchParams;
  const filters = parseReportFilters(params);
  const [itemResult, report] = await Promise.all([
    createSupabaseServiceClient().from("items").select("id, nama").order("nama"),
    getInventoryReport(admin.id, filters),
  ]);
  if (itemResult.error) throw new Error("Daftar barang tidak dapat dimuat.");
  const items = itemResult.data ?? [];
  const exportQuery = new URLSearchParams({ dari: filters.from, sampai: filters.to });
  if (filters.itemId) exportQuery.set("barang", filters.itemId);
  return (
    <div className="admin-page">
      <header className="page-heading">
        <div><p className="eyebrow">PERSEDIAAN</p><h1>Rekapitulasi Stok</h1><p className="muted">Stok awal + masuk − keluar + penyesuaian = stok akhir.</p></div>
        <a className="button button-primary" href={`/admin/rekap/export?${exportQuery.toString()}`}>Ekspor Excel</a>
      </header>
      {filters.error && <p className="form-alert" role="alert">{filters.error} Periode bulan berjalan ditampilkan.</p>}
      <section className="admin-panel">
        <form className="history-filter" method="get">
          <label>Dari tanggal<input name="dari" type="date" max={getJakartaToday()} defaultValue={filters.from} required /></label>
          <label>Sampai tanggal<input name="sampai" type="date" max={getJakartaToday()} defaultValue={filters.to} required /></label>
          <label>Barang<select name="barang" defaultValue={filters.itemId ?? ""}><option value="">Semua barang</option>{items.map((item) => <option key={item.id} value={item.id}>{item.nama}</option>)}</select></label>
          <button className="button button-outline">Terapkan filter</button>
          <Link className="button button-quiet" href="/admin/rekap">Reset</Link>
        </form>
        <p className="report-period">Periode {filters.from} sampai {filters.to}. Transaksi batal tidak masuk hitungan.</p>
        {report.items.length === 0 ? <p className="empty-state">Tidak ada barang untuk filter ini.</p> : <div className="table-scroll">
          <table className="data-table report-table">
            <thead><tr><th>Barang</th><th>Satuan</th><th>Stok Awal</th><th>Masuk</th><th>Keluar</th><th>Penyesuaian</th><th>Stok Akhir</th><th>Status</th></tr></thead>
            <tbody>{report.items.map((row) => <tr key={row.item_id}>
              <td>{row.barang}</td><td>{row.satuan}</td><td>{row.stok_awal}</td><td>{row.masuk}</td><td>{row.keluar}</td>
              <td>{row.penyesuaian > 0 ? "+" : ""}{row.penyesuaian}</td><td><strong>{row.stok_akhir}</strong></td>
              <td><span className={`status-chip ${row.status === "Aman" ? "status-active" : row.status === "Menipis" ? "status-low" : "status-inactive"}`}>{row.status}</span></td>
            </tr>)}</tbody>
          </table>
        </div>}
      </section>

      <section className="report-breakdowns">
        <div className="admin-panel"><div className="section-heading"><div><h2>Keluar per bagian</h2><p>Dikelompokkan per barang dan bagian.</p></div></div>
          {report.per_bagian.length === 0 ? <p className="empty-state">Belum ada pengambilan pada periode ini.</p> : <div className="table-scroll"><table className="data-table"><thead><tr><th>Barang</th><th>Bagian</th><th>Keluar</th></tr></thead><tbody>{report.per_bagian.map((row, index) => <tr key={`${row.item_id}-${row.bagian}-${index}`}><td>{row.barang}<small>{row.satuan}</small></td><td>{row.bagian}</td><td>{row.keluar}</td></tr>)}</tbody></table></div>}
        </div>
        <div className="admin-panel"><div className="section-heading"><div><h2>Keluar per shift</h2><p>Dikelompokkan per barang dan shift.</p></div></div>
          {report.per_shift.length === 0 ? <p className="empty-state">Belum ada pengambilan pada periode ini.</p> : <div className="table-scroll"><table className="data-table"><thead><tr><th>Barang</th><th>Shift</th><th>Keluar</th></tr></thead><tbody>{report.per_shift.map((row, index) => <tr key={`${row.item_id}-${row.shift}-${index}`}><td>{row.barang}<small>{row.satuan}</small></td><td>{row.shift}</td><td>{row.keluar}</td></tr>)}</tbody></table></div>}
        </div>
      </section>
    </div>
  );
}
