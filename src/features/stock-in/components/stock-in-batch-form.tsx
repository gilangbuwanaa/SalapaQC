"use client";

import { useActionState, useState } from "react";
import { submitStockInBatchAction } from "@/features/stock-in/actions";
import { LoaderCircle } from "lucide-react";
import { ItemCombobox } from "@/components/ui/item-combobox";

type ItemOption = { id: string; nama: string; satuan: string };
type EditableRow = { key: string; item_id: string; jumlah: string; keterangan: string };

function emptyRow(): EditableRow {
  return { key: crypto.randomUUID(), item_id: "", jumlah: "", keterangan: "" };
}

export function StockInBatchForm({ items, today, initialKey }: { items: ItemOption[]; today: string; initialKey: string }) {
  const [state, action, pending] = useActionState(submitStockInBatchAction, { error: null, message: null, nextKey: null });
  const currentKey = state.nextKey ?? initialKey;
  return <BatchFields key={currentKey} items={items} today={today} idempotencyKey={currentKey} state={state} action={action} pending={pending} />;
}

function BatchFields({
  items,
  today,
  idempotencyKey,
  state,
  action,
  pending,
}: {
  items: ItemOption[];
  today: string;
  idempotencyKey: string;
  state: { error: string | null; message: string | null; nextKey: string | null };
  action: (payload: FormData) => void;
  pending: boolean;
}) {
  const [rows, setRows] = useState<EditableRow[]>([emptyRow()]);
  const [tanggal, setTanggal] = useState(today);

  function updateRow(key: string, patch: Partial<EditableRow>) {
    setRows((current) => current.map((row) => row.key === key ? { ...row, ...patch } : row));
  }

  return (
    <form action={action} className="stock-in-form">
      <input type="hidden" name="idempotency_key" value={idempotencyKey} />
      <input type="hidden" name="rows" value={JSON.stringify(rows.map(({ item_id, jumlah, keterangan }) => ({ item_id, jumlah: Number(jumlah), keterangan })))} />
      <label className="date-field">Tanggal transaksi
        <input name="tanggal" type="date" value={tanggal} max={today} onChange={(event) => setTanggal(event.target.value)} required />
      </label>
      <div className="stock-in-lines">
        {rows.map((row, index) => (
          <div className="stock-in-line" key={row.key}>
            <label>Barang
              <ItemCombobox items={items} value={row.item_id} onChange={(item_id) => updateRow(row.key, { item_id })} required />
            </label>
            <label>Jumlah
              <input type="number" inputMode="numeric" min="1" step="1" value={row.jumlah} onChange={(event) => updateRow(row.key, { jumlah: event.target.value })} required />
            </label>
            <label>Keterangan
              <input maxLength={500} value={row.keterangan} onChange={(event) => updateRow(row.key, { keterangan: event.target.value })} placeholder="Opsional" />
            </label>
            <button className="button button-quiet remove-line" type="button" onClick={() => setRows((current) => current.length > 1 ? current.filter((item) => item.key !== row.key) : current)} aria-label={`Hapus baris ${index + 1}`}>Hapus</button>
          </div>
        ))}
      </div>
      <div className="form-actions">
        <button className="button button-outline" type="button" onClick={() => setRows((current) => [...current, emptyRow()])} disabled={rows.length >= 1000}>Tambah baris</button>
        <button className="button button-primary" disabled={pending || items.length === 0} aria-busy={pending}>{pending && <LoaderCircle className="button-spinner" size={16} aria-hidden="true" />}{pending ? "Menyimpan…" : "Simpan semua barang masuk"}</button>
      </div>
      {state.error && <p className="form-alert" role="alert">{state.error}</p>}
      {state.message && <p className="notice" role="status">{state.message}</p>}
      {items.length === 0 && <p className="form-alert">Tambahkan barang aktif di Master Barang sebelum mencatat barang masuk.</p>}
    </form>
  );
}
