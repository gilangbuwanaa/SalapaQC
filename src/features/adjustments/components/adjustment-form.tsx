"use client";

import { useActionState } from "react";
import { createAdjustmentAction } from "@/features/adjustments/actions";
import { adjustmentCategories } from "@/features/adjustments/validation";

type ItemOption = { id: string; nama: string; satuan: string };
type State = { error: string | null; message: string | null; nextKey: string | null };

export function AdjustmentForm({ items, today, initialKey }: { items: ItemOption[]; today: string; initialKey: string }) {
  const [state, action, pending] = useActionState(createAdjustmentAction, { error: null, message: null, nextKey: null });
  const currentKey = state.nextKey ?? initialKey;
  return <AdjustmentFields key={currentKey} items={items} today={today} idempotencyKey={currentKey} state={state} action={action} pending={pending} />;
}

function AdjustmentFields({ items, today, idempotencyKey, state, action, pending }: {
  items: ItemOption[];
  today: string;
  idempotencyKey: string;
  state: State;
  action: (payload: FormData) => void;
  pending: boolean;
}) {
  return (
    <form action={action} className="adjustment-form">
      <input type="hidden" name="idempotency_key" value={idempotencyKey} />
      <label>Barang
        <select name="item_id" defaultValue="" required><option value="">Pilih barang</option>{items.map((item) => <option key={item.id} value={item.id}>{item.nama} · {item.satuan}</option>)}</select>
      </label>
      <label>Tanggal penyesuaian
        <input name="tanggal" type="date" defaultValue={today} max={today} required />
      </label>
      <label>Jumlah penyesuaian
        <input name="jumlah" type="number" step="1" required placeholder="Contoh: -2 atau 5" />
        <small>Gunakan angka minus untuk stok berkurang dan angka plus untuk stok bertambah.</small>
      </label>
      <label>Jenis
        <select name="kategori" defaultValue={adjustmentCategories[0]}>{adjustmentCategories.map((category) => <option key={category}>{category}</option>)}</select>
      </label>
      <label className="adjustment-reason">Alasan
        <textarea name="alasan" maxLength={460} required rows={3} placeholder="Jelaskan hasil stock opname atau barang yang rusak/hilang." />
      </label>
      <button className="button button-primary" disabled={pending || items.length === 0}>{pending ? "Menyimpan…" : "Simpan penyesuaian"}</button>
      {items.length === 0 && <p className="form-alert">Tambahkan barang aktif di Master Barang terlebih dahulu.</p>}
      {state.error && <p className="form-alert" role="alert">{state.error}</p>}
      {state.message && <p className="notice" role="status">{state.message}</p>}
    </form>
  );
}
