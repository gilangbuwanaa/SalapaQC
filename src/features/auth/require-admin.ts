import "server-only";
import { redirect } from "next/navigation";
import { AdminAccessError, requireAdminIdentity } from "@/features/auth/access";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { createSupabaseSessionClient } from "@/lib/supabase/session";

export async function requireAdmin() {
  const sessionClient = await createSupabaseSessionClient();
  const { data: { user }, error } = await sessionClient.auth.getUser();
  if (error || !user) redirect("/admin/login");

  const serviceClient = createSupabaseServiceClient();
  try {
    const userId = await requireAdminIdentity(user.id, async (id) => {
      const { data, error: lookupError } = await serviceClient
        .from("admins")
        .select("user_id")
        .eq("user_id", id)
        .maybeSingle();
      if (lookupError) throw lookupError;
      return Boolean(data);
    });
    return { id: userId, email: user.email ?? "" };
  } catch (accessError) {
    if (accessError instanceof AdminAccessError) redirect("/admin/login?akses=ditolak");
    throw accessError;
  }
}
