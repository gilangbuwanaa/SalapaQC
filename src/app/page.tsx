import Image from "next/image";
import Link from "next/link";
import { ArrowRight, LogIn } from "lucide-react";

export default function HomePage() {
  return (
    <main className="page-shell">
      <section className="intro-card" aria-labelledby="page-title">
        <Image className="public-logo" src="/qr/qrcode.png" width={180} height={60} alt="SalapaQC" priority />
        <p className="eyebrow">DEPARTEMEN QUALITY CONTROL</p>
        <h1 id="page-title">Stok Jalur ATK &amp; Kebutuhan QC</h1>
        <p className="subtitle">Catat kebutuhan barang dengan cepat dan mudah.</p>
        <div className="home-actions">
          <Link className="button button-primary home-withdrawal-link" href="/ambil">Ambil Barang<ArrowRight size={18} aria-hidden="true" /></Link>
          <Link className="button button-outline home-admin-link" href="/admin/login"><LogIn size={17} aria-hidden="true" />Masuk Admin</Link>
        </div>
      </section>
    </main>
  );
}
