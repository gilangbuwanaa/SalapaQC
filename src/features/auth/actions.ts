"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { createSupabaseSessionClient } from "@/lib/supabase/session";

export type LoginActionState = { error: string | null };

const loginSchema = z.object({ email: z.email(), password: z.string().min(1) });

export async function loginAction(_previous: LoginActionState, formData: FormData): Promise<LoginActionState> {
  const parsed = loginSchema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return { error: "Masukkan email dan kata sandi yang valid." };

  const authClient = await createSupabaseSessionClient();
  const { data, error } = await authClient.auth.signInWithPassword(parsed.data);
  if (error || !data.user) return { error: "Email atau kata sandi salah, atau akun belum memiliki akses admin." };

  const adminClient = createSupabaseServiceClient();
  const { data: membership, error: membershipError } = await adminClient
    .from("admins")
    .select("user_id")
    .eq("user_id", data.user.id)
    .maybeSingle();

  if (membershipError || !membership) {
    await authClient.auth.signOut();
    return { error: "Email atau kata sandi salah, atau akun belum memiliki akses admin." };
  }

  redirect("/admin/barang");
}

export async function logoutAction() {
  const authClient = await createSupabaseSessionClient();
  await authClient.auth.signOut();
  redirect("/admin/login");
}
