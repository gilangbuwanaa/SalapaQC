"use client";

import { useActionState } from "react";
import { cancelStockInAction } from "@/app/admin/barang-masuk/actions";

export function CancelStockInForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState(cancelStockInAction, { error: null, message: null });
  return (
    <details className="cancel-details">
      <summary>Batalkan</summary>
      <form action={action} className="cancel-form">
        <input type="hidden" name="id" value={id} />
        <label>Alasan pembatalan
          <input name="alasan" maxLength={500} required placeholder="Contoh: salah input jumlah" />
        </label>
        <button className="button button-danger" disabled={pending}>{pending ? "Membatalkan…" : "Konfirmasi pembatalan"}</button>
        {state.error && <p className="form-alert" role="alert">{state.error}</p>}
        {state.message && <p className="notice" role="status">{state.message}</p>}
      </form>
    </details>
  );
}
