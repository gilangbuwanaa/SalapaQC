import Link from "next/link";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/features/auth/require-admin";
import { formatNumberId } from "@/features/inventory/format";

type DashboardSummary = { total_barang: number; menipis: number; habis: number; transaksi_hari_ini: number };

export default async function AdminDashboardPage() {
  const admin = await requireAdmin();
  const { data, error } = await createSupabaseServiceClient().rpc("admin_dashboard_summary", { p_admin_id: admin.id });
  if (error || !data) throw new Error("Ringkasan dashboard tidak dapat dimuat. Pastikan migrasi Tahap 6 sudah dijalankan.");
  const summary = data as DashboardSummary;
  const cards = [
    { label: "Total barang aktif", value: summary.total_barang, href: "/admin/barang", tone: "" },
    { label: "Stok menipis", value: summary.menipis, href: "/admin/rekap", tone: "warning" },
    { label: "Stok habis", value: summary.habis, href: "/admin/rekap", tone: "danger" },
    { label: "Transaksi hari ini", value: summary.transaksi_hari_ini, href: "/admin/riwayat", tone: "" },
  ];
  return (
    <div className="admin-page">
      <header className="page-heading"><div><p className="eyebrow">RINGKASAN INVENTARIS</p><h1>Dashboard</h1><p className="muted">Posisi stok terkini dan aktivitas hari ini.</p></div></header>
      <section className="dashboard-cards" aria-label="Ringkasan stok">
        {cards.map((card) => <Link className={`dashboard-card ${card.tone}`} key={card.label} href={card.href}>
          <span>{card.label}</span><strong className="tabular-nums">{formatNumberId(card.value)}</strong>
        </Link>)}
      </section>
      <section className="admin-panel dashboard-actions">
        <div className="section-heading"><div><h2>Menu persediaan</h2><p>Buka pencatatan transaksi atau rekap periode.</p></div></div>
        <div className="dashboard-links">
          <Link className="button button-primary" href="/admin/rekap">Lihat rekapitulasi</Link>
          <Link className="button button-outline" href="/admin/barang-masuk">Catat barang masuk</Link>
          <Link className="button button-outline" href="/admin/riwayat">Riwayat pengambilan</Link>
          <Link className="button button-outline" href="/admin/penyesuaian">Penyesuaian stok</Link>
        </div>
      </section>
    </div>
  );
}
