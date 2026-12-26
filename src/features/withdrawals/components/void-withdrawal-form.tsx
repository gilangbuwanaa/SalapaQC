"use client";

import { useActionState, useId, useState } from "react";
import { voidWithdrawalAction } from "@/features/withdrawals/actions";
import { formatNumberId } from "@/features/inventory/format";
import { LoaderCircle } from "lucide-react";

export function VoidWithdrawalForm({ id, itemName, quantity, unit }: { id: string; itemName: string; quantity: number; unit: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [state, action, pending] = useActionState(voidWithdrawalAction, { error: null, message: null });
  const titleId = useId();
  return <>
    <button className="button button-danger button-small" type="button" onClick={() => setOpen(true)}>Batalkan</button>
    {open && <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !pending) setOpen(false); }}>
      <section className="delete-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <p className="eyebrow">RIWAYAT PENGAMBILAN</p>
        <h2 id={titleId}>Batalkan pengambilan?</h2>
        <p>Barang <strong>{itemName}</strong>, jumlah <strong>{formatNumberId(quantity)} {unit}</strong>.</p>
        <p className="muted">Stok akan dikembalikan dan data transaksi tetap tersimpan.</p>
        <form action={action} className="cancel-form modal-cancel-form" aria-busy={pending}>
          <input type="hidden" name="withdrawal_id" value={id} />
          <label>Alasan pembatalan
            <input name="alasan" value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} required placeholder="Contoh: salah input barang" />
          </label>
          {state.error && <p className="form-alert" role="alert">{state.error}</p>}
          {state.message && <p className="notice" role="status">{state.message}</p>}
          <div className="dialog-actions">
            <button className="button button-outline" type="button" onClick={() => setOpen(false)} disabled={pending}>Kembali</button>
            <button className="button button-danger" disabled={pending} aria-busy={pending}>{pending && <LoaderCircle className="button-spinner" size={16} aria-hidden="true" />}{pending ? "Membatalkan…" : "Konfirmasi pembatalan"}</button>
          </div>
        </form>
      </section>
    </div>}
  </>;
}
