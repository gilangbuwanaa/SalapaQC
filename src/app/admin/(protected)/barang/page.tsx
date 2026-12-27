import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { ITEM_UNITS } from "@/features/items/validation";
import { createItemAction, setItemActiveAction, updateItemAction } from "@/features/items/actions";
import { ImportItemsForm } from "@/features/items/components/import-items-form";
import { DeleteItemDialog } from "@/features/items/components/delete-item-dialog";
import { SetItemActiveDialog } from "@/features/items/components/set-item-active-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { ItemSearchList } from "@/features/items/components/item-search-list";

const resultMessages: Record<string, string> = {
  created: "Barang baru berhasil ditambahkan.",
  updated: "Perubahan barang berhasil disimpan.",
  activated: "Barang berhasil diaktifkan.",
  deactivated: "Barang berhasil dinonaktifkan.",
  duplicate: "Nama barang sudah digunakan.",
  invalid: "Periksa kembali data barang yang dimasukkan.",
  failed: "Perubahan gagal disimpan. Coba lagi.",
  "unit-locked": "Satuan tidak dapat diubah karena barang sudah memiliki transaksi.",
};

export default async function MasterBarangPage({ searchParams }: { searchParams: Promise<{ hasil?: string }> }) {
  const params = await searchParams;
  const client = createSupabaseServiceClient();
  const { data: items, error } = await client.from("items").select("id, nama, satuan, stok_minimum, aktif, created_at").order("nama");
  if (error) throw new Error("Daftar barang tidak dapat dimuat.");

  const itemIds = (items ?? []).map((item) => item.id);
  const [stockIn, withdrawals, adjustments] = itemIds.length ? await Promise.all([
    client.from("stock_in").select("item_id").in("item_id", itemIds),
    client.from("withdrawals").select("item_id").in("item_id", itemIds),
    client.from("adjustments").select("item_id").in("item_id", itemIds),
  ]) : [{ data: [] }, { data: [] }, { data: [] }];
  const historyIds = new Set([
    ...(stockIn.data ?? []).map((row) => row.item_id),
    ...(withdrawals.data ?? []).map((row) => row.item_id),
    ...(adjustments.data ?? []).map((row) => row.item_id),
  ]);

  return (
    <div className="admin-page">
      <header className="page-heading">
        <div><p className="eyebrow">INVENTARIS</p><h1>Master Barang</h1><p className="muted">Kelola nama, satuan dasar, dan batas minimum stok.</p></div>
        <span className="count-pill">{items?.length ?? 0} barang</span>
      </header>

      {params.hasil && resultMessages[params.hasil] && <p className="notice" role="status">{resultMessages[params.hasil]}</p>}

      <section className="admin-panel" aria-labelledby="add-item-title">
        <div className="section-heading"><div><h2 id="add-item-title">Tambah barang</h2><p>Barang baru langsung berstatus aktif. Stok awal diisi lewat barang masuk atau impor.</p></div></div>
        <form action={createItemAction} className="item-form item-form-new">
          <label>Nama barang<input name="nama" maxLength={160} required /></label>
          <label>Satuan<select name="satuan" defaultValue="PCS">{ITEM_UNITS.map((unit) => <option key={unit}>{unit}</option>)}</select></label>
          <label>Stok minimum<input name="stok_minimum" type="number" min="0" step="1" defaultValue="0" required /></label>
          <SubmitButton pendingLabel="Menambahkan…">Tambah barang</SubmitButton>
        </form>
      </section>

      <section className="admin-panel"><ImportItemsForm /></section>

      <section className="admin-panel" aria-labelledby="item-list-title">
        <div className="section-heading"><div><h2 id="item-list-title">Daftar barang</h2><p>Satuan terkunci setelah barang memiliki transaksi, termasuk transaksi yang dibatalkan.</p></div></div>
        {(!items || items.length === 0) ? <EmptyState title="Belum ada barang" description="Tambahkan barang satu per satu atau mulai dari template Excel." href="#add-item-title" action="Tambah barang" /> : (
          <ItemSearchList items={items.map((item) => {
              const hasTransactions = historyIds.has(item.id);
              return { id: item.id, name: item.nama, content: (
                <article className="item-card" key={item.id}>
                  <form action={updateItemAction} className="item-form item-form-edit">
                    <input type="hidden" name="id" value={item.id} />
                    <label>Nama<input name="nama" defaultValue={item.nama} maxLength={160} required /></label>
                    <label>Satuan
                      <select name="satuan" defaultValue={item.satuan} disabled={hasTransactions}>
                        {ITEM_UNITS.map((unit) => <option key={unit}>{unit}</option>)}
                      </select>
                      {hasTransactions && <input type="hidden" name="satuan" value={item.satuan} />}
                    </label>
                    <label>Stok minimum<input name="stok_minimum" type="number" min="0" step="1" defaultValue={item.stok_minimum} required /></label>
                    <SubmitButton variant="outline" pendingLabel="Menyimpan…">Simpan</SubmitButton>
                  </form>
                  <div className="item-meta">
                    <StatusBadge status={item.aktif ? "success" : "inactive"}>{item.aktif ? "Aktif" : "Nonaktif"}</StatusBadge>
                    {hasTransactions && <span className="unit-lock">Satuan terkunci</span>}
                    <form action={setItemActiveAction}>
                      <input type="hidden" name="id" value={item.id} />
                      <input type="hidden" name="aktif" value={String(!item.aktif)} />
                      <SetItemActiveDialog id={item.id} name={item.nama} active={item.aktif} />
                    </form>
                    <DeleteItemDialog id={item.id} name={item.nama} />
                  </div>
                </article>
              ) };
            })} />
        )}
      </section>
    </div>
  );
}
