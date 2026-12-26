-- Tahap 5: pembatalan pengambilan dan penyesuaian stok atomik/idempoten.
alter table public.adjustments add column idempotency_key uuid;
create unique index adjustments_idempotency_key_uq
  on public.adjustments (idempotency_key) where idempotency_key is not null;

create index withdrawals_history_created_id_idx
  on public.withdrawals (created_at desc, id desc);
create index withdrawals_history_date_idx
  on public.withdrawals (tanggal desc, id desc);

create or replace function public.admin_void_withdrawal(
  p_admin_id uuid,
  p_withdrawal_id uuid,
  p_alasan text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_item_id uuid;
  v_withdrawal public.withdrawals%rowtype;
begin
  if p_admin_id is null or not exists (
    select 1 from public.admins a where a.user_id = p_admin_id
  ) then
    raise exception using errcode = '42501', message = 'Admin tidak valid.';
  end if;
  if nullif(btrim(p_alasan), '') is null or length(btrim(p_alasan)) > 500 then
    raise exception using errcode = '22023', message = 'Alasan pembatalan wajib diisi (maksimal 500 karakter).';
  end if;

  select w.item_id into v_item_id
  from public.withdrawals w
  where w.id = p_withdrawal_id;
  if v_item_id is null then
    raise exception using errcode = 'P0002', message = 'Pengambilan tidak ditemukan.';
  end if;

  -- Lock order matches submit_withdrawals, stock-in and adjustment operations.
  perform i.id from public.items i where i.id = v_item_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Barang pengambilan tidak ditemukan.';
  end if;
  select w.* into v_withdrawal
  from public.withdrawals w
  where w.id = p_withdrawal_id
  for update;
  if v_withdrawal.id is null then
    raise exception using errcode = 'P0002', message = 'Pengambilan tidak ditemukan.';
  end if;
  if v_withdrawal.voided_at is not null then
    return jsonb_build_object('voided', false, 'duplicate', true);
  end if;

  update public.withdrawals
  set voided_at = statement_timestamp(),
      voided_by = p_admin_id,
      void_reason = btrim(p_alasan)
  where id = p_withdrawal_id;
  return jsonb_build_object('voided', true, 'duplicate', false);
end;
$$;
revoke all on function public.admin_void_withdrawal(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.admin_void_withdrawal(uuid, uuid, text) to service_role;

create or replace function public.admin_create_adjustment(
  p_admin_id uuid,
  p_idempotency_key uuid,
  p_tanggal date,
  p_item_id uuid,
  p_jumlah integer,
  p_alasan text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_adjustment public.adjustments%rowtype;
  v_stock bigint;
begin
  if p_admin_id is null or not exists (
    select 1 from public.admins a where a.user_id = p_admin_id
  ) then
    raise exception using errcode = '42501', message = 'Admin tidak valid.';
  end if;
  if p_idempotency_key is null or p_item_id is null or p_tanggal is null or p_jumlah is null or p_jumlah = 0 then
    raise exception using errcode = '22023', message = 'Tanggal, barang, dan jumlah nonzero wajib diisi.';
  end if;
  if nullif(btrim(p_alasan), '') is null or length(btrim(p_alasan)) > 500 then
    raise exception using errcode = '22023', message = 'Alasan wajib diisi (maksimal 500 karakter).';
  end if;
  if p_tanggal > (statement_timestamp() at time zone 'Asia/Jakarta')::date then
    raise exception using errcode = '22007', message = 'Tanggal penyesuaian tidak boleh di masa depan.';
  end if;

  -- Serialize reuse of the same key even when two requests name different items.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_idempotency_key::text, 0));
  select a.* into v_adjustment
  from public.adjustments a
  where a.idempotency_key = p_idempotency_key;
  if v_adjustment.id is not null then
    if v_adjustment.item_id <> p_item_id or v_adjustment.tanggal <> p_tanggal
      or v_adjustment.jumlah <> p_jumlah or v_adjustment.alasan <> btrim(p_alasan) then
      raise exception using errcode = '22023', message = 'Kunci idempotensi sudah dipakai untuk data penyesuaian lain.';
    end if;
    return jsonb_build_object('adjustment_id', v_adjustment.id, 'duplicate', true);
  end if;

  perform i.id from public.items i
  where i.id = p_item_id and i.aktif
  for update;
  if not found then
    raise exception using errcode = '23503', message = 'Barang tidak ditemukan atau tidak aktif.';
  end if;

  if p_jumlah < 0 then
    v_stock := private.stock_on_hand(p_item_id);
    if v_stock + p_jumlah < 0 then
      raise exception using errcode = '23514', message = 'Penyesuaian ditolak karena stok akan menjadi negatif.';
    end if;
  end if;

  insert into public.adjustments (tanggal, item_id, jumlah, alasan, admin_id, idempotency_key)
  values (p_tanggal, p_item_id, p_jumlah, btrim(p_alasan), p_admin_id, p_idempotency_key)
  returning * into v_adjustment;
  return jsonb_build_object('adjustment_id', v_adjustment.id, 'duplicate', false);
end;
$$;
revoke all on function public.admin_create_adjustment(uuid, uuid, date, uuid, integer, text) from public, anon, authenticated;
grant execute on function public.admin_create_adjustment(uuid, uuid, date, uuid, integer, text) to service_role;
