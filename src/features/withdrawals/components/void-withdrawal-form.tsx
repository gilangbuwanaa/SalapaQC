"use client";

import { useActionState } from "react";
import { voidWithdrawalAction } from "@/features/withdrawals/actions";

export function VoidWithdrawalForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState(voidWithdrawalAction, { error: null, message: null });
  return (
    <details className="cancel-details">
      <summary>Batalkan</summary>
      <form action={action} className="cancel-form">
        <input type="hidden" name="withdrawal_id" value={id} />
        <label>Alasan pembatalan
          <input name="alasan" maxLength={500} required placeholder="Contoh: salah input barang" />
        </label>
        <button className="button button-danger" disabled={pending}>{pending ? "Membatalkan…" : "Konfirmasi pembatalan"}</button>
        {state.error && <p className="form-alert" role="alert">{state.error}</p>}
        {state.message && <p className="notice" role="status">{state.message}</p>}
      </form>
    </details>
  );
}
