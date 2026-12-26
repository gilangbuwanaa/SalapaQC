"use client";

import { useActionState } from "react";
import { confirmStockInImportAction, previewStockInFileAction } from "@/features/stock-in/actions";
import { formatDateId, formatNumberId } from "@/features/inventory/format";
import { LoaderCircle } from "lucide-react";

export function StockInImportForm() {
  const [preview, previewAction, previewPending] = useActionState(previewStockInFileAction, {
    fileName: null,
    fileHash: null,
    idempotencyKey: null,
    rows: [],
    errors: [],
    error: null,
  });
  const [result, confirmAction, confirmPending] = useActionState(confirmStockInImportAction, {
    error: null,
    message: null,
    nextKey: null,
  });
  const canConfirm = Boolean(preview.fileHash && preview.idempotencyKey && preview.rows.length > 0 && preview.errors.length === 0);

  return (
    <div className="import-box">
      <div className="section-heading">
        <div><h2>Impor barang masuk</h2><p>File .xlsx, maksimal 2 MB dan 1.000 baris data. Impor ulang file yang sama tidak menambah transaksi lagi.</p></div>
        <a className="button button-outline" href="/admin/barang-masuk/template">Unduh template</a>
      </div>
      <form action={previewAction} className="import-form">
        <label className="file-input-label" htmlFor="stock-in-file">Pilih file .xlsx</label>
        <input id="stock-in-file" name="file" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" required />
        <button className="button button-primary" disabled={previewPending} aria-busy={previewPending}>{previewPending && <LoaderCircle className="button-spinner" size={16} aria-hidden="true" />}{previewPending ? "Memeriksa…" : "Pratinjau file"}</button>
      </form>
      {preview.error && <p className="form-alert" role="alert">{preview.error}</p>}
      {preview.fileName && (
        <div className="preview-box">
          <h3>Pratinjau: {preview.fileName}</h3>
          {preview.rows.length > 0 && <div className="table-scroll"><table className="data-table"><thead><tr><th>Baris</th><th>Tanggal</th><th>Barang</th><th>Jumlah</th><th>Keterangan</th></tr></thead><tbody>
            {preview.rows.map((row) => <tr key={row.excelRow}><td>{formatNumberId(row.excelRow)}</td><td>{formatDateId(row.tanggal)}</td><td>{row.nama_barang}</td><td className="numeric-cell">{formatNumberId(row.jumlah)}</td><td>{row.keterangan || "—"}</td></tr>)}
          </tbody></table></div>}
          {preview.errors.length > 0 && <div className="import-result import-errors"><p>Perbaiki baris berikut, lalu unggah kembali file:</p><ul>{preview.errors.map((issue) => <li key={`${issue.row}-${issue.message}`}>Baris {issue.row}: {issue.message}</li>)}</ul></div>}
          {canConfirm && <form action={confirmAction} className="confirm-import-form">
            <input type="hidden" name="file_hash" value={preview.fileHash!} />
            <input type="hidden" name="idempotency_key" value={preview.idempotencyKey!} />
            <input type="hidden" name="rows" value={JSON.stringify(preview.rows.map(({ tanggal, item_id, jumlah, keterangan }) => ({ tanggal, item_id, jumlah, keterangan })))} />
            <button className="button button-primary" disabled={confirmPending} aria-busy={confirmPending}>{confirmPending && <LoaderCircle className="button-spinner" size={16} aria-hidden="true" />}{confirmPending ? "Menyimpan…" : `Simpan ${preview.rows.length} baris`}</button>
          </form>}
        </div>
      )}
      {result.error && <p className="form-alert" role="alert">{result.error}</p>}
      {result.message && <p className="notice" role="status">{result.message}</p>}
    </div>
  );
}
