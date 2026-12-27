import Link from "next/link";
import { VoidWithdrawalForm } from "@/features/withdrawals/components/void-withdrawal-form";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/features/auth/require-admin";
import { sanitizeHistorySearch } from "@/features/withdrawals/history-validation";
import { getJakartaToday, isNotFutureDate } from "@/features/inventory/dates";
import { formatDateId, formatDateTimeId, formatNumberId } from "@/features/inventory/format";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";

type SearchParams = { q?: string; dari?: string; sampai?: string; bagian?: string; shift?: string; barang?: string; halaman?: string };
const departments = ["BISCUIT", "CANDY", "PM", "RM", "LAB", "DEPT LAINNYA"] as const;
const shifts = ["1", "2", "3", "0"] as const;

function validDate(value: string | undefined, today: string) {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) && isNotFutureDate(value, today) ? value : "";
}

export default async function WithdrawalHistoryPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireAdmin();
  const params = await searchParams;
  const today = getJakartaToday();
  const search = sanitizeHistorySearch(params.q);
  const from = validDate(params.dari, today);
  const until = validDate(params.sampai, today);
  const department = departments.find((value) => value === params.bagian) ?? "";
  const shift = shifts.find((value) => value === params.shift) ?? "";
  const itemId = /^[0-9a-f-]{36}$/i.test(params.barang ?? "") ? params.barang! : "";
  const page = params.halaman && /^\d+$/.test(params.halaman) ? Math.min(100_000, Math.max(1, Number(params.halaman))) : 1;
  const pageSize = 50;
  const client = createSupabaseServiceClient();
  const [itemResult, historyResult] = await Promise.all([
    client.from("items").select("id, nama, satuan").order("nama"),
    (() => {
      let query = client.from("withdrawals")
        .select("id, request_id, tanggal, bagian, shift, nama, nik, item_id, jumlah, created_at, voided_at, void_reason, items(nama, satuan)", { count: "exact" })
        .order("tanggal", { ascending: false })
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range((page - 1) * pageSize, page * pageSize - 1);
      if (search) query = query.or(`nama.ilike.%${search}%,nik.ilike.%${search}%`);
      if (from) query = query.gte("tanggal", from);
      if (until) query = query.lte("tanggal", until);
      if (department) query = query.eq("bagian", department);
      if (shift) query = query.eq("shift", Number(shift));
      if (itemId) query = query.eq("item_id", itemId);
      return query;
    })(),
  ]);
  if (itemResult.error || historyResult.error) throw new Error("Riwayat pengambilan tidak dapat dimuat.");
  const items = itemResult.data ?? [];
  const entries = historyResult.data ?? [];
  const total = historyResult.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const pageHref = (nextPage: number) => {
    const query = new URLSearchParams();
    if (search) query.set("q", search);
    if (from) query.set("dari", from);
    if (until) query.set("sampai", until);
    if (department) query.set("bagian", department);
    if (shift) query.set("shift", shift);
    if (itemId) query.set("barang", itemId);
    query.set("halaman", String(nextPage));
    return `/admin/riwayat?${query.toString()}`;
  };

  return (
    <div className="admin-page">
      <header className="page-heading">
        <div><p className="eyebrow">PERSEDIAAN</p><h1>Riwayat Pengambilan</h1><p className="muted">Cari transaksi dan batalkan pengambilan dengan alasan tercatat.</p></div>
        <span className="count-pill">{formatNumberId(total)} transaksi</span>
      </header>
      <section className="admin-panel" aria-labelledby="withdrawal-history-heading">
        <div className="section-heading"><div><h2 id="withdrawal-history-heading">Filter riwayat</h2><p>Nama dan NIK dicari tanpa membedakan huruf besar/kecil.</p></div></div>
        <form className="history-filter" method="get">
          <label>Nama / NIK<input name="q" maxLength={80} defaultValue={search} placeholder="Cari nama atau NIK" /></label>
          <label>Dari tanggal<input type="date" name="dari" max={today} defaultValue={from} /></label>
          <label>Sampai tanggal<input type="date" name="sampai" max={today} defaultValue={until} /></label>
          <label>Bagian<select name="bagian" defaultValue={department}><option value="">Semua bagian</option>{departments.map((value) => <option key={value}>{value}</option>)}</select></label>
          <label>Shift<select name="shift" defaultValue={shift}><option value="">Semua shift</option>{shifts.map((value) => <option key={value}>{value}</option>)}</select></label>
          <label>Barang<select name="barang" defaultValue={itemId}><option value="">Semua barang</option>{items.map((item) => <option key={item.id} value={item.id}>{item.nama}</option>)}</select></label>
          <button className="button button-outline">Terapkan filter</button>
          <Link className="button button-quiet" href="/admin/riwayat">Reset</Link>
        </form>
        {entries.length === 0 ? <EmptyState title="Tidak ada transaksi yang cocok" description="Ubah filter atau reset untuk melihat semua pengambilan." href="/admin/riwayat" action="Reset filter" /> : (
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>Tanggal</th><th>Pengambil</th><th>Bagian / Shift</th><th>Barang</th><th className="numeric-cell">Jumlah</th><th>Status</th><th>Aksi</th></tr></thead>
              <tbody>{entries.map((entry) => {
                const item = Array.isArray(entry.items) ? entry.items[0] : entry.items;
                return <tr key={entry.id}>
                  <td>{formatDateId(entry.tanggal)}<small>{formatDateTimeId(entry.created_at)}</small></td>
                  <td>{entry.nama}<small>NIK: {entry.nik}</small></td>
                  <td>{entry.bagian}<small>Shift {entry.shift}</small></td>
                  <td>{item?.nama ?? "Barang tidak ditemukan"}<small>{item?.satuan ?? ""}</small></td>
                  <td className="numeric-cell">{formatNumberId(entry.jumlah)}</td>
                  <td>{entry.voided_at ? <><StatusBadge status="inactive">Dibatalkan</StatusBadge>{entry.void_reason && <small>Alasan: {entry.void_reason}</small>}</> : <StatusBadge status="success">Aktif</StatusBadge>}</td>
                  <td>{entry.voided_at ? "—" : <VoidWithdrawalForm id={entry.id} itemName={item?.nama ?? "Barang tidak ditemukan"} quantity={entry.jumlah} unit={item?.satuan ?? ""} />}</td>
                </tr>;
              })}</tbody>
            </table>
          </div>
        )}
        {totalPages > 1 && <nav className="pagination" aria-label="Halaman riwayat pengambilan">
          {page > 1 ? <Link className="button button-outline" href={pageHref(page - 1)}>Sebelumnya</Link> : <span />}
          <span>Halaman {Math.min(page, totalPages)} dari {totalPages}</span>
          {page < totalPages ? <Link className="button button-outline" href={pageHref(page + 1)}>Berikutnya</Link> : <span />}
        </nav>}
      </section>
    </div>
  );
}
