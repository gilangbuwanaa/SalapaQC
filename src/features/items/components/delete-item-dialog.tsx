"use client";

import { useActionState, useId, useState } from "react";
import { deleteItemAction } from "@/features/items/actions";
import { LoaderCircle } from "lucide-react";

export function DeleteItemDialog({ id, name }: { id: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(deleteItemAction, { error: null, message: null });
  const titleId = useId();
  const descriptionId = useId();

  return <>
    <button className="button button-danger button-small" type="button" onClick={() => setOpen(true)}>Hapus</button>
    {open && <div className="dialog-backdrop">
      <section className="delete-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descriptionId}>
        <p className="eyebrow">MASTER BARANG</p>
        <h2 id={titleId}>Hapus barang?</h2>
        <p id={descriptionId}>Barang <strong>{name}</strong> akan dihapus permanen jika belum memiliki transaksi.</p>
        <p className="delete-hint">Jika barang pernah masuk, keluar, atau disesuaikan, hapus akan ditolak. Gunakan Nonaktifkan untuk menyimpan riwayatnya.</p>
        <form action={action} className="dialog-actions">
          <input type="hidden" name="id" value={id} />
          <button className="button button-outline" type="button" onClick={() => setOpen(false)} disabled={pending}>Kembali</button>
          <button className="button button-danger" autoFocus disabled={pending} aria-busy={pending}>{pending && <LoaderCircle className="button-spinner" size={16} aria-hidden="true" />}{pending ? "Memeriksa…" : "Hapus permanen"}</button>
        </form>
        {state.error && <p className="form-alert" role="alert">{state.error}</p>}
        {state.message && <p className="notice" role="status">{state.message}</p>}
      </section>
    </div>}
  </>;
}
