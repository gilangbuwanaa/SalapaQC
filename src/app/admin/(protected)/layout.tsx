import Link from "next/link";
import { logoutAction } from "@/app/admin/actions";
import { requireAdmin } from "@/lib/admin/require-admin";

export default async function ProtectedAdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const admin = await requireAdmin();
  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <Link href="/admin" className="brand-mark">Salapa<span>QC</span></Link>
        <p className="sidebar-caption">STOK ATK &amp; LABEL PALLET</p>
        <nav aria-label="Navigasi admin">
          <Link className="nav-link" href="/admin/barang">Master Barang</Link>
          <Link className="nav-link" href="/admin/barang-masuk">Barang Masuk</Link>
          <Link className="nav-link" href="/admin/riwayat">Riwayat Pengambilan</Link>
          <Link className="nav-link" href="/admin/penyesuaian">Penyesuaian Stok</Link>
          <Link className="nav-link" href="/admin/rekap">Rekapitulasi</Link>
        </nav>
        <div className="sidebar-footer">
          <span className="admin-email">{admin.email}</span>
          <form action={logoutAction}><button className="button button-quiet">Keluar</button></form>
        </div>
      </aside>
      <main className="admin-content">{children}</main>
    </div>
  );
}
