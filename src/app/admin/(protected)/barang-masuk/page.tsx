import { randomUUID } from "node:crypto";
import Link from "next/link";
import { CancelStockInForm } from "@/features/stock-in/components/cancel-stock-in-form";
import { StockInBatchForm } from "@/features/stock-in/components/stock-in-batch-form";
import { StockInImportForm } from "@/features/stock-in/components/stock-in-import-form";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { getJakartaToday, isNotFutureDate } from "@/features/inventory/dates";
import { formatDateId, formatNumberId } from "@/features/inventory/format";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";

type SearchParams = { dari?: string; sampai?: string; barang?: string; halaman?: string };

export default async function StockInPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const today = getJakartaToday();
  const dari = params.dari && isNotFutureDate(params.dari, today) ? params.dari : "";
  const sampai = params.sampai && isNotFutureDate(params.sampai, today) ? params.sampai : "";
  const itemId = params.barang && /^[0-9a-f-]{36}$/i.test(params.barang) ? params.barang : "";
  const pageNumber = params.halaman && /^\d+$/.test(params.halaman) ? Math.max(1, Number(params.halaman)) : 1;
  const pageSize = 50;
  const client = createSupabaseServiceClient();
  const [itemResult, historyResult] = await Promise.all([
    client.from("items").select("id, nama, satuan, aktif").order("nama"),
    (() => {
      let query = client
        .from("stock_in")
        .select("id, tanggal, item_id, jumlah, keterangan, created_at, voided_at, void_reason, items(nama, satuan)", { count: "exact" })
        .order("tanggal", { ascending: false })
        .order("created_at", { ascending: false })
        .range((pageNumber - 1) * pageSize, pageNumber * pageSize - 1);
      if (dari) query = query.gte("tanggal", dari);
      if (sampai) query = query.lte("tanggal", sampai);
      if (itemId) query = query.eq("item_id", itemId);
      return query;
    })(),
  ]);
  if (itemResult.error || historyResult.error) throw new Error("Data barang masuk tidak dapat dimuat.");
  const items = itemResult.data ?? [];
  const activeItems = items.filter((item) => item.aktif);
  const history = historyResult.data ?? [];
  const totalPages = Math.max(1, Math.ceil((historyResult.count ?? 0) / pageSize));
  const paginationHref = (page: number) => {
    const query = new URLSearchParams();
    if (dari) query.set("dari", dari);
    if (sampai) query.set("sampai", sampai);
    if (itemId) query.set("barang", itemId);
    query.set("halaman", String(page));
    return `/admin/barang-masuk?${query.toString()}`;
  };

  return (
    <div className="admin-page">
      <header className="page-heading">
        <div><p className="eyebrow">PERSEDIAAN</p><h1>Barang Masuk</h1><p className="muted">Catat beberapa barang dalam satu batch atau impor dengan pratinjau.</p></div>
        <span className="count-pill">{formatNumberId(activeItems.length)} barang aktif</span>
      </header>

      <section className="admin-panel" aria-labelledby="manual-stock-in-heading">
        <div className="section-heading"><div><h2 id="manual-stock-in-heading">Input beberapa barang</h2><p>Semua baris disimpan bersama atau tidak ada yang disimpan.</p></div></div>
        <StockInBatchForm items={activeItems} today={today} initialKey={randomUUID()} />
      </section>

      <section className="admin-panel"><StockInImportForm /></section>

      <section className="admin-panel" aria-labelledby="history-heading">
        <div className="section-heading"><div><h2 id="history-heading">Riwayat barang masuk</h2><p>{historyResult.count ?? 0} transaksi sesuai filter · {pageSize} per halaman.</p></div></div>
        <form className="history-filter" method="get">
          <label>Dari tanggal<input type="date" name="dari" max={today} defaultValue={dari} /></label>
          <label>Sampai tanggal<input type="date" name="sampai" max={today} defaultValue={sampai} /></label>
          <label>Barang<select name="barang" defaultValue={itemId}><option value="">Semua barang</option>{items.map((item) => <option key={item.id} value={item.id}>{item.nama}</option>)}</select></label>
          <button className="button button-outline">Terapkan filter</button>
          <a className="button button-quiet" href="/admin/barang-masuk">Reset</a>
        </form>
        {history.length === 0 ? <EmptyState title="Belum ada transaksi barang masuk" description="Catat barang masuk atau ubah filter tanggal dan barang." href="#manual-stock-in-heading" action="Input barang masuk" /> : (
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>Tanggal</th><th>Barang</th><th className="numeric-cell">Jumlah</th><th>Keterangan</th><th>Status</th><th>Aksi</th></tr></thead>
              <tbody>
                {history.map((entry) => {
                  const item = Array.isArray(entry.items) ? entry.items[0] : entry.items;
                  return <tr key={entry.id}>
                    <td>{formatDateId(entry.tanggal)}</td>
                    <td>{item?.nama ?? "Barang tidak ditemukan"}<small>{item?.satuan ?? ""}</small></td>
                    <td className="numeric-cell">{formatNumberId(entry.jumlah)}</td>
                    <td>{entry.keterangan || "—"}</td>
                    <td>{entry.voided_at ? <StatusBadge status="inactive">Dibatalkan</StatusBadge> : <StatusBadge status="success">Aktif</StatusBadge>}{entry.voided_at && entry.void_reason && <small>Alasan: {entry.void_reason}</small>}</td>
                    <td>{entry.voided_at ? "—" : <CancelStockInForm id={entry.id} itemName={item?.nama ?? "Barang tidak ditemukan"} quantity={entry.jumlah} unit={item?.satuan ?? ""} />}</td>
                  </tr>;
                })}
              </tbody>
            </table>
          </div>
        )}
        {totalPages > 1 && <nav className="pagination" aria-label="Halaman riwayat">
          {pageNumber > 1 ? <Link className="button button-outline" href={paginationHref(pageNumber - 1)}>Sebelumnya</Link> : <span />}
          <span>Halaman {Math.min(pageNumber, totalPages)} dari {totalPages}</span>
          {pageNumber < totalPages ? <Link className="button button-outline" href={paginationHref(pageNumber + 1)}>Berikutnya</Link> : <span />}
        </nav>}
      </section>
    </div>
  );
}
