import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "@/features/auth/components/login-form";

export const metadata: Metadata = { title: "Login Admin | SalapaQC", robots: { index: false, follow: false } };

export default async function AdminLoginPage({ searchParams }: { searchParams: Promise<{ akses?: string }> }) {
  const params = await searchParams;
  return (
    <main className="login-shell">
      <section className="login-card" aria-labelledby="login-title">
        <Link className="brand-mark" href="/"><span>QC</span>Department</Link>
        <p className="eyebrow">AREA ADMINISTRATOR</p>
        <h1 id="login-title">Masuk ke Sistem</h1>
        <p className="muted">Gunakan akun yang sudah didaftarkan oleh administrator.</p>
        {params.akses === "ditolak" && <p className="form-alert" role="alert">Akun ini tidak terdaftar sebagai admin.</p>}
        <LoginForm />
      </section>
    </main>
  );
}
