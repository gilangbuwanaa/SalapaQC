"use client";

import { useEffect } from "react";
import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AdminError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    window.addEventListener("online", reset, { once: true });
    return () => window.removeEventListener("online", reset);
  }, [reset]);

  return <div className="admin-page admin-error" role="alert">
    <section className="admin-panel">
      <p className="eyebrow">HALAMAN TIDAK DAPAT DIMUAT</p>
      <h1>Periksa koneksi, lalu coba lagi</h1>
      <p className="muted">Data belum berhasil ditampilkan. Periksa koneksi internet Anda.</p>
      <Button variant="outline" onClick={reset}><RotateCw size={16} aria-hidden="true" />Coba lagi</Button>
    </section>
  </div>;
}
