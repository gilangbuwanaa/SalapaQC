export default function HomePage() {
  return (
    <main className="page-shell">
      <section className="intro-card" aria-labelledby="page-title">
        <p className="eyebrow">DEPARTEMEN QUALITY CONTROL</p>
        <h1 id="page-title">SalapaQC</h1>
        <p className="subtitle">Stok ATK &amp; Label Pallet</p>
        <div className="status-row">
          <span className="status-dot" aria-hidden="true" />
          Fondasi aplikasi siap dikonfigurasi
        </div>
        <p className="next-step">
          Tahap berikutnya akan menambahkan login admin dan pengelolaan barang.
        </p>
        <a className="home-admin-link" href="/admin/login">Masuk admin</a>
      </section>
    </main>
  );
}
