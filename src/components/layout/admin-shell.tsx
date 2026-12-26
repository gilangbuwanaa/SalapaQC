import Link from "next/link";
import { logoutAction } from "@/features/auth/actions";

export function AdminShell({ adminEmail, children }: { adminEmail: string; children: React.ReactNode }) {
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
          <span className="admin-email">{adminEmail}</span>
          <form action={logoutAction}><button className="button button-quiet">Keluar</button></form>
        </div>
      </aside>
      <main className="admin-content">{children}</main>
    </div>
  );
}
