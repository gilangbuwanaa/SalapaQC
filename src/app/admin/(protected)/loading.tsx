import { Skeleton } from "@/components/ui/skeleton";

export default function AdminLoading() {
  return <div className="admin-page admin-loading" aria-label="Memuat halaman admin" aria-busy="true">
    <Skeleton className="skeleton-heading" />
    <section className="admin-panel"><Skeleton className="skeleton-subheading" /><Skeleton className="skeleton-block" /></section>
    <section className="admin-panel"><Skeleton className="skeleton-subheading" /><Skeleton className="skeleton-table" /></section>
  </div>;
}
