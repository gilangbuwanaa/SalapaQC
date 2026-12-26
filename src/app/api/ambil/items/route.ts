import { NextResponse } from "next/server";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { publicItemDto } from "@/features/withdrawals/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = createSupabaseServiceClient();
  const { data, error } = await supabase.rpc("public_available_items");
  if (error) return NextResponse.json({ error: "Daftar barang sementara tidak tersedia." }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  const items = ((data ?? []) as unknown[]).map(publicItemDto).filter((item): item is NonNullable<typeof item> => item !== null);
  return NextResponse.json({ items }, { headers: { "Cache-Control": "private, no-store" } });
}
