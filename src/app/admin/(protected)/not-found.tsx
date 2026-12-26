import { EmptyState } from "@/components/ui/empty-state";

export default function AdminNotFound() {
  return <div className="admin-page"><EmptyState title="Halaman tidak ditemukan" description="Alamat ini tidak tersedia atau sudah berubah." href="/admin" action="Kembali ke dashboard" /></div>;
}
