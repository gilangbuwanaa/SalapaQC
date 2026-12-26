-- Master Barang: hapus permanen hanya jika belum pernah ada transaksi.
-- Pemeriksaan tidak mengecualikan transaksi yang sudah dibatalkan.
create or replace function public.admin_delete_item(
  p_admin_id uuid,
  p_item_id uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_item_id uuid;
begin
  if p_admin_id is null or not exists (
    select 1 from public.admins a where a.user_id = p_admin_id
  ) then
    raise exception using errcode = '42501', message = 'Admin tidak valid.';
  end if;

  select i.id into v_item_id
  from public.items i
  where i.id = p_item_id
  for update;

  if v_item_id is null then
    raise exception using errcode = 'P0002', message = 'Barang tidak ditemukan.';
  end if;

  if exists (select 1 from public.stock_in s where s.item_id = v_item_id)
      or exists (select 1 from public.withdrawals w where w.item_id = v_item_id)
      or exists (select 1 from public.adjustments a where a.item_id = v_item_id) then
    raise exception using errcode = 'P0001', message = 'Barang memiliki transaksi; nonaktifkan barang agar riwayat tetap tersimpan.';
  end if;

  delete from public.items i where i.id = v_item_id;
  return jsonb_build_object('deleted', true, 'item_id', v_item_id);
end;
$$;

revoke all on function public.admin_delete_item(uuid, uuid) from public, anon, authenticated;
grant execute on function public.admin_delete_item(uuid, uuid) to service_role;
