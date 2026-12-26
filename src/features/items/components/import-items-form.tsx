"use client";

import { useActionState } from "react";
import { importItemsAction } from "@/features/items/actions";
import { LoaderCircle } from "lucide-react";

export function ImportItemsForm() {
  const [state, action, pending] = useActionState(importItemsAction, { summary: null, error: null });
  return (
    <div className="import-box">
      <div className="section-heading">
        <div><h2>Impor dari Excel</h2><p>File .xlsx, maksimal 2 MB dan 1.000 baris data.</p></div>
        <a className="button button-outline" href="/admin/barang/template">Unduh template</a>
      </div>
      <form action={action} className="import-form">
        <label className="file-input-label" htmlFor="item-file">Pilih file .xlsx</label>
        <input id="item-file" name="file" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" required />
        <button className="button button-primary" disabled={pending} aria-busy={pending}>{pending && <LoaderCircle className="button-spinner" size={16} aria-hidden="true" />}{pending ? "Mengimpor…" : "Impor barang"}</button>
      </form>
      {state.error && <p className="form-alert" role="alert">{state.error}</p>}
      {state.summary && (
        <div className="import-result" aria-live="polite">
          <p><strong>{state.summary.successCount}</strong> barang berhasil diimpor; <strong>{state.summary.errors.length}</strong> baris gagal.</p>
          {state.summary.errors.length > 0 && <ul>{state.summary.errors.map((issue) => <li key={`${issue.row}-${issue.message}`}>Baris {issue.row}: {issue.message}</li>)}</ul>}
        </div>
      )}
    </div>
  );
}
