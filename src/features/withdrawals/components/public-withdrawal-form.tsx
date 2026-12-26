"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { getJakartaToday } from "@/features/inventory/dates";
import { withdrawalDepartments, withdrawalShifts } from "@/features/withdrawals/validation";
import { ItemCombobox } from "@/components/ui/item-combobox";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateId, formatNumberId } from "@/features/inventory/format";
import { Check, LoaderCircle, RotateCw } from "lucide-react";

type PublicItem = { id: string; nama: string; satuan: string; stok_tersedia: number };
type Line = { itemId: string; jumlah: string };
type ReceiptLine = { nama: string; satuan: string; jumlah: number };

function yesterday(today: string) {
  const date = new Date(`${today}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

function newKey() {
  return globalThis.crypto.randomUUID();
}

export function PublicWithdrawalForm() {
  const today = useMemo(() => getJakartaToday(), []);
  const [items, setItems] = useState<PublicItem[]>([]);
  const [itemsLoading, setItemsLoading] = useState(true);
  const [itemLoadError, setItemLoadError] = useState<string | null>(null);
  const [tanggal, setTanggal] = useState(today);
  const [bagian, setBagian] = useState<(typeof withdrawalDepartments)[number]>(withdrawalDepartments[0]);
  const [shift, setShift] = useState<(typeof withdrawalShifts)[number]>(1);
  const [nama, setNama] = useState("");
  const [nik, setNik] = useState("");
  const [lines, setLines] = useState<Line[]>([{ itemId: "", jumlah: "1" }]);
  const [website, setWebsite] = useState("");
  const [pending, setPending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [receipt, setReceipt] = useState<ReceiptLine[] | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(newKey);

  async function loadItems() {
    setItemsLoading(true);
    setErrors([]);
    setItemLoadError(null);
    try {
      const response = await fetch("/api/ambil/items", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Daftar barang tidak tersedia.");
      setItems(result.items as PublicItem[]);
    } catch (error) {
      const message = error instanceof Error && error.message !== "Failed to fetch" ? error.message : "Koneksi terputus. Periksa jaringan, lalu coba lagi.";
      setItemLoadError(message);
      setErrors([message]);
    } finally {
      setItemsLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    void fetch("/api/ambil/items", { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Daftar barang tidak tersedia.");
        if (active) setItems(result.items as PublicItem[]);
      })
      .catch((error: unknown) => {
        if (active) {
          const message = error instanceof Error && error.message !== "Failed to fetch" ? error.message : "Koneksi terputus. Periksa jaringan, lalu coba lagi.";
          setItemLoadError(message);
          setErrors([message]);
        }
      })
      .finally(() => { if (active) setItemsLoading(false); });
    return () => { active = false; };
  }, []);

  function updateLine(index: number, patch: Partial<Line>) {
    setLines((current) => current.map((line, lineIndex) => lineIndex === index ? { ...line, ...patch } : line));
  }

  function addLine() {
    setLines((current) => [...current, { itemId: "", jumlah: "1" }]);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setErrors([]);
    const selectedLines = lines.filter((line) => line.itemId);
    const validationErrors: string[] = [];
    if (!tanggal) validationErrors.push("Tanggal wajib diisi.");
    if (!nama.trim()) validationErrors.push("Nama lengkap wajib diisi.");
    if (!nik.trim()) validationErrors.push("NIK wajib diisi.");
    lines.forEach((line, index) => {
      if (!line.itemId) validationErrors.push(`Pilih barang pada baris ${index + 1}.`);
      if (!/^[1-9]\d*$/.test(line.jumlah)) validationErrors.push(`Jumlah pada baris ${index + 1} harus berupa bilangan bulat lebih dari nol.`);
    });
    if (new Set(selectedLines.map((line) => line.itemId)).size !== selectedLines.length) validationErrors.push("Setiap barang hanya boleh dipilih satu kali.");
    if (validationErrors.length) { setErrors(validationErrors); return; }

    setConfirming(true);
  }

  async function confirmSubmit() {
    if (pending) return;
    const selectedLines = lines.filter((line) => line.itemId);
    setPending(true);
    try {
      const response = await fetch("/api/ambil", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotency_key: idempotencyKey,
          tanggal,
          bagian,
          shift,
          nama: nama.trim(),
          nik: nik.trim(),
          items: selectedLines.map((line) => ({ item_id: line.itemId, jumlah: Number(line.jumlah) })),
          website,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.error || "Pengambilan gagal disimpan.");
      setReceipt(result.receipt as ReceiptLine[]);
      setIdempotencyKey(newKey());
      setConfirming(false);
      void loadItems();
    } catch (error) {
      const message = error instanceof Error && error.message !== "Failed to fetch" ? error.message : "Koneksi terputus. Pengambilan belum terkirim; periksa jaringan lalu coba lagi.";
      setErrors([message]);
      setConfirming(false);
    } finally {
      setPending(false);
    }
  }

  function reset() {
    setReceipt(null);
    setNama("");
    setNik("");
    setTanggal(today);
    setBagian(withdrawalDepartments[0]);
    setShift(1);
    setLines([{ itemId: "", jumlah: "1" }]);
    setErrors([]);
  }

  const hasAvailableItems = items.some((item) => item.stok_tersedia > 0);
  if (receipt) {
    return (
      <section className="withdrawal-receipt" aria-live="polite">
        <span className="receipt-check"><Check size={24} aria-hidden="true" /></span>
        <p className="eyebrow">PENGAMBILAN TERSIMPAN</p>
        <h2>Pengambilan berhasil dicatat</h2>
        <p className="muted">Simpan ringkasan ini sebagai bukti pengambilan.</p>
        <ul>{receipt.map((line, index) => <li key={`${line.nama}-${index}`}><span>{line.nama}</span><strong>{formatNumberId(line.jumlah)} {line.satuan}</strong></li>)}</ul>
        <button className="button button-primary button-wide" type="button" onClick={reset}>Input pengambilan lain</button>
      </section>
    );
  }

  return (
    <form className="withdrawal-form" onSubmit={submit} noValidate>
      <div className="withdrawal-field-grid">
        <label>Tanggal
          <input type="date" value={tanggal} min={yesterday(today)} max={today} onChange={(event) => setTanggal(event.target.value)} />
        </label>
        <label>Bagian
          <select value={bagian} onChange={(event) => setBagian(event.target.value as typeof bagian)}>{withdrawalDepartments.map((option) => <option key={option}>{option}</option>)}</select>
        </label>
        <label>Shift
          <select value={shift} onChange={(event) => setShift(Number(event.target.value) as typeof shift)}>{withdrawalShifts.map((option) => <option key={option} value={option}>Shift {option}</option>)}</select>
        </label>
        <label>Nama lengkap
          <input autoComplete="name" value={nama} maxLength={160} onChange={(event) => setNama(event.target.value)} />
        </label>
        <label>NIK
          <input inputMode="numeric" autoComplete="off" value={nik} maxLength={80} onChange={(event) => setNik(event.target.value)} />
        </label>
      </div>

      <section className="withdrawal-items" aria-labelledby="withdrawal-items-title">
        <div className="section-heading">
          <div><h2 id="withdrawal-items-title">Barang yang diambil</h2><p>Pilih barang dan masukkan jumlahnya.</p></div>
          <span className="count-pill">{itemsLoading ? "Memuat…" : `${items.length} barang`}</span>
        </div>
        {itemsLoading ? <div className="public-loading" role="status" aria-label="Memuat daftar barang"><Skeleton className="skeleton-subheading" /><Skeleton className="skeleton-block" /></div> : itemLoadError ? <div className="public-load-error" role="alert"><p>{itemLoadError}</p><button className="button button-outline" type="button" onClick={() => void loadItems()}><RotateCw size={16} aria-hidden="true" />Coba muat ulang</button></div> : !hasAvailableItems ? <p className="empty-state">Belum ada barang dengan stok tersedia.</p> : (
          <div className="withdrawal-line-list">
            {lines.map((line, index) => {
              const chosen = items.find((item) => item.id === line.itemId);
              const options = items.filter((item) => item.stok_tersedia > 0 && (item.id === line.itemId || !lines.some((other, otherIndex) => otherIndex !== index && other.itemId === item.id)));
              const searchableOptions = options.map((item) => ({ ...item, satuan: `stok ${formatNumberId(item.stok_tersedia)} ${item.satuan}` }));
              return <div className="withdrawal-line" key={index}>
                <label className="withdrawal-item-select">Barang
                  <ItemCombobox items={searchableOptions} value={line.itemId} onChange={(itemId) => updateLine(index, { itemId })} required />
                </label>
                <label>Jumlah
                  <input type="number" inputMode="numeric" min="1" step="1" max={chosen?.stok_tersedia || undefined} value={line.jumlah} onChange={(event) => updateLine(index, { jumlah: event.target.value })} />
                </label>
                <div className="withdrawal-stock"><span>Satuan</span><strong>{chosen?.satuan ?? "—"}</strong><small>Stok tersedia: {chosen ? formatNumberId(chosen.stok_tersedia) : "—"}</small></div>
                {lines.length > 1 && <button className="button button-quiet remove-line" type="button" aria-label={`Hapus baris barang ${index + 1}`} onClick={() => setLines((current) => current.filter((_, lineIndex) => lineIndex !== index))}>Hapus</button>}
              </div>;
            })}
            <button className="button button-outline" type="button" onClick={addLine} disabled={lines.length >= items.filter((item) => item.stok_tersedia > 0).length}>+ Tambah barang</button>
          </div>
        )}
      </section>

      <label className="withdrawal-honeypot" aria-hidden="true" tabIndex={-1}>Website<input tabIndex={-1} autoComplete="off" value={website} onChange={(event) => setWebsite(event.target.value)} /></label>
      {errors.length > 0 && <div className="form-alert withdrawal-errors" role="alert" aria-live="assertive">
        <ul>{errors.map((error, index) => <li key={`${index}-${error}`}>{error}</li>)}</ul>
      </div>}
      <button className="button button-primary button-wide submit-withdrawal" disabled={pending || itemsLoading || !hasAvailableItems} type="submit" aria-busy={pending}>{pending && <LoaderCircle className="button-spinner" size={18} aria-hidden="true" />}{pending ? "Mengirim…" : "Kirim pengambilan"}</button>
      <p className="withdrawal-footnote">Stok akan diperiksa kembali saat pengambilan disimpan.</p>
      {confirming && <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !pending) setConfirming(false); }}>
        <section className="delete-dialog withdrawal-confirmation" role="dialog" aria-modal="true" aria-labelledby="withdrawal-confirm-title">
          <p className="eyebrow">PERIKSA KEMBALI</p>
          <h2 id="withdrawal-confirm-title">Konfirmasi pengambilan</h2>
          <dl className="confirmation-summary">
            <div><dt>Tanggal</dt><dd>{formatDateId(tanggal)}</dd></div>
            <div><dt>Nama / NIK</dt><dd>{nama.trim()} · {nik.trim()}</dd></div>
            <div><dt>Bagian / shift</dt><dd>{bagian} · Shift {shift}</dd></div>
          </dl>
          <ul className="withdrawal-confirm-lines">{lines.map((line, index) => {
            const item = items.find((candidate) => candidate.id === line.itemId);
            return item ? <li key={`${item.id}-${index}`}><span>{item.nama}</span><strong>{formatNumberId(Number(line.jumlah))} {item.satuan}</strong></li> : null;
          })}</ul>
          <div className="dialog-actions">
            <button className="button button-outline" type="button" onClick={() => setConfirming(false)} disabled={pending}>Kembali mengedit</button>
            <button className="button button-primary" type="button" onClick={() => void confirmSubmit()} disabled={pending} aria-busy={pending}>{pending && <LoaderCircle className="button-spinner" size={18} aria-hidden="true" />}{pending ? "Mengirim…" : "Konfirmasi dan kirim"}</button>
          </div>
        </section>
      </div>}
    </form>
  );
}
