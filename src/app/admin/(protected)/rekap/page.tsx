import Link from "next/link";
import { getInventoryReport } from "@/features/reports/data";
import { parseReportFilters } from "@/features/reports/filters";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/features/auth/require-admin";
import { getJakartaToday } from "@/features/inventory/dates";
import { formatDateId, formatNumberId } from "@/features/inventory/format";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";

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
        <p className="report-period">Periode {formatDateId(filters.from)} sampai {formatDateId(filters.to)}. Transaksi batal tidak masuk hitungan.</p>
        {report.items.length === 0 ? <EmptyState title="Tidak ada barang untuk filter ini" description="Reset filter untuk menampilkan seluruh barang." href="/admin/rekap" action="Reset filter" /> : <div className="table-scroll">
          <table className="data-table report-table">
            <thead><tr><th>Barang</th><th>Satuan</th><th className="numeric-cell">Stok Awal</th><th className="numeric-cell">Masuk</th><th className="numeric-cell">Keluar</th><th className="numeric-cell">Penyesuaian</th><th className="numeric-cell">Stok Akhir</th><th>Status</th><th>Keterangan</th></tr></thead>
            <tbody>{report.items.map((row) => <tr key={row.item_id}>
              <td>{row.barang}</td><td>{row.satuan}</td><td className="numeric-cell">{formatNumberId(row.stok_awal)}</td><td className="numeric-cell">{formatNumberId(row.masuk)}</td><td className="numeric-cell">{formatNumberId(row.keluar)}</td>
              <td className="numeric-cell">{row.penyesuaian > 0 ? "+" : ""}{formatNumberId(row.penyesuaian)}</td><td className="numeric-cell"><strong>{formatNumberId(row.stok_akhir)}</strong></td>
              <td><StatusBadge status={row.status === "Aman" ? "success" : row.status === "Menipis" ? "warning" : "danger"}>{row.status}</StatusBadge></td><td className="report-note">{row.keterangan || "-"}</td>
            </tr>)}</tbody>
          </table>
        </div>}
      </section>

      <section className="report-breakdowns">
        <div className="admin-panel"><div className="section-heading"><div><h2>Keluar per bagian</h2><p>Dikelompokkan per barang dan bagian.</p></div></div>
          {report.per_bagian.length === 0 ? <EmptyState title="Belum ada pengambilan" description="Belum ada transaksi untuk periode ini." /> : <div className="table-scroll"><table className="data-table"><thead><tr><th>Barang</th><th>Bagian</th><th className="numeric-cell">Keluar</th></tr></thead><tbody>{report.per_bagian.map((row, index) => <tr key={`${row.item_id}-${row.bagian}-${index}`}><td>{row.barang}<small>{row.satuan}</small></td><td>{row.bagian}</td><td className="numeric-cell">{formatNumberId(row.keluar)}</td></tr>)}</tbody></table></div>}
        </div>
        <div className="admin-panel"><div className="section-heading"><div><h2>Keluar per shift</h2><p>Dikelompokkan per barang dan shift.</p></div></div>
          {report.per_shift.length === 0 ? <EmptyState title="Belum ada pengambilan" description="Belum ada transaksi untuk periode ini." /> : <div className="table-scroll"><table className="data-table"><thead><tr><th>Barang</th><th>Shift</th><th className="numeric-cell">Keluar</th></tr></thead><tbody>{report.per_shift.map((row, index) => <tr key={`${row.item_id}-${row.shift}-${index}`}><td>{row.barang}<small>{row.satuan}</small></td><td>{formatNumberId(Number(row.shift ?? 0))}</td><td className="numeric-cell">{formatNumberId(row.keluar)}</td></tr>)}</tbody></table></div>}
        </div>
      </section>
    </div>
  );
}
