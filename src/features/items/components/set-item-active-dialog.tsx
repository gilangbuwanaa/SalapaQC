"use client";

import { useState } from "react";
import { setItemActiveAction } from "@/features/items/actions";
import { SubmitButton } from "@/components/ui/submit-button";

export function SetItemActiveDialog({ id, name, active }: { id: string; name: string; active: boolean }) {
  const [open, setOpen] = useState(false);
  const nextActive = !active;
  return <>
    <button className="button button-quiet" type="button" onClick={() => setOpen(true)}>{active ? "Nonaktifkan" : "Aktifkan"}</button>
    {open && <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
      <section className="delete-dialog" role="dialog" aria-modal="true" aria-labelledby={`item-status-${id}`}>
        <p className="eyebrow">MASTER BARANG</p>
        <h2 id={`item-status-${id}`}>{active ? "Nonaktifkan barang?" : "Aktifkan barang?"}</h2>
        <p>Barang <strong>{name}</strong> akan {active ? "disembunyikan dari pilihan transaksi baru" : "tersedia untuk transaksi baru"}. Riwayat dan jumlah stoknya tetap tersimpan.</p>
        <form action={setItemActiveAction} className="dialog-actions">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="aktif" value={String(nextActive)} />
          <button className="button button-outline" type="button" onClick={() => setOpen(false)}>Kembali</button>
          <SubmitButton pendingLabel={active ? "Menonaktifkan…" : "Mengaktifkan…"}>{active ? "Nonaktifkan" : "Aktifkan"}</SubmitButton>
        </form>
      </section>
    </div>}
  </>;
}
