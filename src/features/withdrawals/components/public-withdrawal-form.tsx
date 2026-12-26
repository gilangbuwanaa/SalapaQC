"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { getJakartaToday } from "@/features/inventory/dates";
import { withdrawalDepartments, withdrawalShifts } from "@/features/withdrawals/validation";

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
  const [tanggal, setTanggal] = useState(today);
  const [bagian, setBagian] = useState<(typeof withdrawalDepartments)[number]>(withdrawalDepartments[0]);
  const [shift, setShift] = useState<(typeof withdrawalShifts)[number]>(1);
  const [nama, setNama] = useState("");
  const [nik, setNik] = useState("");
  const [lines, setLines] = useState<Line[]>([{ itemId: "", jumlah: "1" }]);
  const [website, setWebsite] = useState("");
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [receipt, setReceipt] = useState<ReceiptLine[] | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(newKey);

  async function loadItems() {
    setItemsLoading(true);
    try {
      const response = await fetch("/api/ambil/items", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Daftar barang tidak tersedia.");
      setItems(result.items as PublicItem[]);
    } catch (error) {
      setErrors([error instanceof Error ? error.message : "Daftar barang tidak tersedia."]);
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
        if (active) setErrors([error instanceof Error ? error.message : "Daftar barang tidak tersedia."]);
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
      void loadItems();
    } catch (error) {
      setErrors([error instanceof Error ? error.message : "Pengambilan gagal disimpan."]);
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
        <span className="receipt-check" aria-hidden="true">✓</span>
        <p className="eyebrow">PENGAMBILAN TERSIMPAN</p>
        <h2>Pengambilan berhasil dicatat</h2>
        <p className="muted">Simpan ringkasan ini sebagai bukti pengambilan.</p>
        <ul>{receipt.map((line, index) => <li key={`${line.nama}-${index}`}><span>{line.nama}</span><strong>{line.jumlah} {line.satuan}</strong></li>)}</ul>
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
        {itemsLoading ? <p className="empty-state">Memuat daftar barang…</p> : !hasAvailableItems ? <p className="empty-state">Belum ada barang dengan stok tersedia.</p> : (
          <div className="withdrawal-line-list">
            {lines.map((line, index) => {
              const chosen = items.find((item) => item.id === line.itemId);
              const options = items.filter((item) => item.id === line.itemId || !lines.some((other, otherIndex) => otherIndex !== index && other.itemId === item.id));
              return <div className="withdrawal-line" key={index}>
                <label className="withdrawal-item-select">Barang
                  <select value={line.itemId} onChange={(event) => updateLine(index, { itemId: event.target.value })}>
                    <option value="">Pilih barang</option>
                    {options.map((item) => <option key={item.id} value={item.id} disabled={item.stok_tersedia <= 0}>{item.nama} · stok {item.stok_tersedia} {item.satuan}</option>)}
                  </select>
                </label>
                <label>Jumlah
                  <input type="number" inputMode="numeric" min="1" step="1" max={chosen?.stok_tersedia || undefined} value={line.jumlah} onChange={(event) => updateLine(index, { jumlah: event.target.value })} />
                </label>
                <div className="withdrawal-stock"><span>Satuan</span><strong>{chosen?.satuan ?? "—"}</strong><small>Stok tersedia: {chosen?.stok_tersedia ?? "—"}</small></div>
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
      <button className="button button-primary button-wide submit-withdrawal" disabled={pending || itemsLoading || !hasAvailableItems} type="submit">{pending ? "Mengirim…" : "Kirim pengambilan"}</button>
      <p className="withdrawal-footnote">Stok akan diperiksa kembali saat pengambilan disimpan.</p>
    </form>
  );
}
