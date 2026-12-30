"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { Boxes, ChartNoAxesCombined, ChevronLeft, ChevronRight, ClipboardList, LayoutDashboard, LogOut, PackagePlus, SlidersHorizontal } from "lucide-react";
import { logoutAction } from "@/features/auth/actions";
import { Button } from "@/components/ui/button";

const navigation = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/barang", label: "Master Barang", icon: Boxes },
  { href: "/admin/barang-masuk", label: "Barang Masuk", icon: PackagePlus },
  { href: "/admin/riwayat", label: "Riwayat Pengambilan", icon: ClipboardList },
  { href: "/admin/penyesuaian", label: "Penyesuaian Stok", icon: SlidersHorizontal },
  { href: "/admin/rekap", label: "Rekapitulasi", icon: ChartNoAxesCombined },
];

const sidebarPreferenceEvent = "salapaqc-sidebar-preference-change";

function subscribeToSidebarPreference(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(sidebarPreferenceEvent, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(sidebarPreferenceEvent, onChange);
  };
}

function getSidebarPreference() {
  return window.localStorage.getItem("salapaqc-admin-sidebar") === "collapsed";
}

function getServerSidebarPreference() {
  return false;
}

export function AdminShell({ adminEmail, children }: { adminEmail: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const collapsed = useSyncExternalStore(subscribeToSidebarPreference, getSidebarPreference, getServerSidebarPreference);
  const [mobileOpen, setMobileOpen] = useState(false);

  const toggleCollapsed = () => {
    window.localStorage.setItem("salapaqc-admin-sidebar", collapsed ? "expanded" : "collapsed");
    window.dispatchEvent(new Event(sidebarPreferenceEvent));
  };

  return (
    <div className={`admin-shell${collapsed ? " is-collapsed" : ""}${mobileOpen ? " mobile-open" : ""}`}>
      {mobileOpen && <button className="sidebar-scrim" type="button" aria-label="Tutup navigasi" onClick={() => setMobileOpen(false)} />}
      <aside className="admin-sidebar" aria-label="Navigasi admin">
        <div className="sidebar-brand-row">
          <Link href="/admin" className="sidebar-brand" aria-label="QC Department, dashboard">
            <Image src="/brand/logo-sqc.png" width={132} height={44} alt="QC Department" priority />
          </Link>
          <Button className="sidebar-toggle desktop-sidebar-toggle" variant="ghost" size="icon" type="button" onClick={toggleCollapsed} aria-label={collapsed ? "Perlebar navigasi" : "Perkecil navigasi"} title={collapsed ? "Perlebar navigasi" : "Perkecil navigasi"}>
            {collapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
          </Button>
          <Button className="sidebar-toggle mobile-sidebar-toggle" variant="ghost" size="icon" type="button" onClick={() => setMobileOpen((open) => !open)} aria-label={mobileOpen ? "Tutup navigasi" : "Buka navigasi"} title={mobileOpen ? "Tutup navigasi" : "Buka navigasi"}>
            {mobileOpen ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
          </Button>
        </div>
        <p className="sidebar-caption">STOK JALUR KEBUTUHAN DEPT.QC</p>
        <nav className="admin-nav" aria-label="Menu utama">
          {navigation.map(({ href, label, icon: Icon }) => {
            const active = href === "/admin" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link key={href} className={`nav-link${active ? " is-active" : ""}`} href={href} aria-current={active ? "page" : undefined} title={label} onClick={() => setMobileOpen(false)}>
                <Icon size={19} strokeWidth={1.9} aria-hidden="true" />
                <span className="nav-label">{label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="sidebar-footer">
          <span className="admin-email" title={adminEmail}>{adminEmail}</span>
          <form action={logoutAction} className="sidebar-logout-form">
            <Button variant="outline" className="sidebar-logout" title="Keluar" aria-label="Keluar">
              <LogOut size={16} aria-hidden="true" /><span className="sidebar-logout-label">Keluar</span>
            </Button>
          </form>
        </div>
      </aside>
      <main className="admin-content">
        <header className="admin-topbar">
          <div className="admin-topbar-mobile">
            <Button className="sidebar-toggle" variant="ghost" size="icon" type="button" onClick={() => setMobileOpen(true)} aria-label="Buka navigasi"><ChevronRight size={18} /></Button>
          </div>
        </header>
        {children}
      </main>
    </div>
  );
}
