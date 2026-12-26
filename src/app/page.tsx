export default function HomePage() {
  return (
    <main className="page-shell">
      <section className="intro-card" aria-labelledby="page-title">
        <p className="eyebrow">DEPARTEMEN QUALITY CONTROL</p>
        <h1 id="page-title">SalapaQC</h1>
        <p className="subtitle">Stok ATK &amp; Label Pallet</p>
        <p className="next-step">Ajukan kebutuhan ATK dan label pallet melalui formulir pengambilan.</p>
        <a className="home-admin-link" href="/ambil">Form pengambilan</a>
        <a className="home-admin-link" href="/admin/login">Masuk admin</a>
      </section>
    </main>
  );
}
