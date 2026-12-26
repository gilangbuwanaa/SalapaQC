import { AdminShell } from "@/components/layout/admin-shell";
import { requireAdmin } from "@/features/auth/require-admin";

export default async function ProtectedAdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const admin = await requireAdmin();
  return <AdminShell adminEmail={admin.email}>{children}</AdminShell>;
}
