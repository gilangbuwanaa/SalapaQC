"use client";

import { useActionState, useId, useRef, useState } from "react";
import { createAdjustmentAction } from "@/features/adjustments/actions";
import { adjustmentCategories } from "@/features/adjustments/validation";
import { formatDateId, formatNumberId } from "@/features/inventory/format";
import { EmptyState } from "@/components/ui/empty-state";
import { LoaderCircle } from "lucide-react";
import { ItemCombobox } from "@/components/ui/item-combobox";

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
  const formRef = useRef<HTMLFormElement>(null);
  const formId = useId();
  const [confirming, setConfirming] = useState(false);
  const [itemId, setItemId] = useState("");
  const [tanggal, setTanggal] = useState(today);
  const [jumlah, setJumlah] = useState("");
  const [kategori, setKategori] = useState<string>(adjustmentCategories[0]);
  const [alasan, setAlasan] = useState("");
  const selectedItem = items.find((item) => item.id === itemId);

  if (items.length === 0) {
    return <EmptyState title="Belum ada barang aktif" description="Aktifkan atau tambahkan barang sebelum mencatat penyesuaian." href="/admin/barang" action="Buka Master Barang" />;
  }

  function openConfirmation() {
    if (formRef.current?.reportValidity()) setConfirming(true);
  }

  return <>
    <form id={formId} ref={formRef} action={action} className="adjustment-form" onSubmit={(event) => { if (!confirming) { event.preventDefault(); openConfirmation(); } }}>
      <input type="hidden" name="idempotency_key" value={idempotencyKey} />
      <label>Barang
        <ItemCombobox name="item_id" items={items} value={itemId} onChange={setItemId} required />
      </label>
      <label>Tanggal penyesuaian
        <input name="tanggal" type="date" value={tanggal} max={today} onChange={(event) => setTanggal(event.target.value)} required />
      </label>
      <label>Jumlah penyesuaian
        <input name="jumlah" type="number" inputMode="numeric" step="1" value={jumlah} onChange={(event) => setJumlah(event.target.value)} required placeholder="Contoh: -2 atau 5" />
        <small>Gunakan angka minus untuk stok berkurang dan angka plus untuk stok bertambah.</small>
      </label>
      <label>Jenis
        <select name="kategori" value={kategori} onChange={(event) => setKategori(event.target.value)}>{adjustmentCategories.map((category) => <option key={category}>{category}</option>)}</select>
      </label>
      <label className="adjustment-reason">Alasan
        <textarea name="alasan" maxLength={460} value={alasan} onChange={(event) => setAlasan(event.target.value)} required rows={3} placeholder="Jelaskan hasil stock opname atau barang yang rusak/hilang." />
      </label>
      {state.error && <p className="form-alert" role="alert">{state.error}</p>}
      {state.message && <p className="notice" role="status">{state.message}</p>}
      <button className="button button-primary" type="button" onClick={openConfirmation} disabled={pending}>Tinjau penyesuaian</button>
    </form>
    {confirming && <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !pending) setConfirming(false); }}>
      <section className="delete-dialog" role="dialog" aria-modal="true" aria-labelledby="adjustment-confirm-title">
        <p className="eyebrow">KONFIRMASI PENYESUAIAN</p>
        <h2 id="adjustment-confirm-title">Simpan perubahan stok?</h2>
        <dl className="confirmation-summary">
          <div><dt>Barang</dt><dd>{selectedItem?.nama ?? "—"}</dd></div>
          <div><dt>Jumlah perubahan</dt><dd>{jumlah.startsWith("-") ? "−" : "+"}{formatNumberId(Math.abs(Number(jumlah)))} {selectedItem?.satuan ?? ""}</dd></div>
          <div><dt>Tanggal</dt><dd>{formatDateId(tanggal)}</dd></div>
          <div><dt>Alasan</dt><dd>{kategori}: {alasan}</dd></div>
        </dl>
        {state.error && <p className="form-alert" role="alert">{state.error}</p>}
        <div className="dialog-actions">
          <button className="button button-outline" type="button" onClick={() => setConfirming(false)} disabled={pending}>Kembali mengedit</button>
          <button className="button button-primary" type="submit" form={formId} disabled={pending} aria-busy={pending}>{pending && <LoaderCircle className="button-spinner" size={16} aria-hidden="true" />}{pending ? "Menyimpan…" : "Konfirmasi penyesuaian"}</button>
        </div>
      </section>
    </div>}
  </>;
}
