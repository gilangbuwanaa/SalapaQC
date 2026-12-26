-- Tahap 3: batch barang masuk atomik, perlindungan impor ganda, dan pembatalan aman.
create table public.stock_in_batches (
  id uuid primary key default gen_random_uuid(),
  idempotency_key uuid not null unique,
  file_sha256 text,
  admin_id uuid not null references public.admins (user_id) on delete restrict,
  result jsonb,
  created_at timestamptz not null default now(),
  check (file_sha256 is null or file_sha256 ~ '^[0-9a-f]{64}$')
);
create unique index stock_in_batches_file_sha256_uq
  on public.stock_in_batches (file_sha256) where file_sha256 is not null;
alter table public.stock_in add column batch_id uuid references public.stock_in_batches (id) on delete restrict;

alter table public.stock_in_batches enable row level security;
revoke all on table public.stock_in_batches from public, anon, authenticated;
grant select, insert, update on table public.stock_in_batches to service_role;

create or replace function public.admin_stock_in_batch(
  p_admin_id uuid,
  p_idempotency_key uuid,
  p_file_sha256 text,
  p_tanggal date,
  p_rows jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_batch_id uuid;
  v_existing_result jsonb;
  v_item_id uuid;
  v_row jsonb;
  v_tanggal date;
  v_jumlah integer;
  v_count integer := 0;
begin
  if p_admin_id is null or not exists (
    select 1 from public.admins a where a.user_id = p_admin_id
  ) then
    raise exception using errcode = '42501', message = 'Admin tidak valid.';
  end if;
  if p_idempotency_key is null then
    raise exception using errcode = '22023', message = 'Kunci idempotensi wajib ada.';
  end if;
  if p_file_sha256 is not null and p_file_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = '22023', message = 'Hash file tidak valid.';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception using errcode = '22023', message = 'Baris barang masuk harus berupa array.';
  end if;
  if jsonb_array_length(p_rows) < 1 or jsonb_array_length(p_rows) > 1000 then
    raise exception using errcode = '22023', message = 'Batch harus berisi 1 sampai 1.000 baris.';
  end if;

  insert into public.stock_in_batches (idempotency_key, file_sha256, admin_id)
  values (p_idempotency_key, p_file_sha256, p_admin_id)
  on conflict do nothing
  returning id into v_batch_id;
  if v_batch_id is null then
    select b.id, b.result into v_batch_id, v_existing_result
      from public.stock_in_batches b where b.idempotency_key = p_idempotency_key;
    if v_batch_id is null and p_file_sha256 is not null then
      select b.id, b.result into v_batch_id, v_existing_result
        from public.stock_in_batches b where b.file_sha256 = p_file_sha256;
    end if;
    if v_batch_id is null then
      raise exception using errcode = '40001', message = 'Batch duplikat sedang diproses; coba ulangi.';
    end if;
    return coalesce(v_existing_result, '{}'::jsonb) || jsonb_build_object('duplicate', true);
  end if;

  -- Validasi semua baris dan tanggal lebih dulu. Tidak ada baris yang ditulis jika satu baris invalid.
  for v_row in select value from jsonb_array_elements(p_rows)
  loop
    if nullif(v_row->>'item_id', '') is null or (v_row->>'jumlah') !~ '^[1-9][0-9]*$' then
      raise exception using errcode = '22023', message = 'Item dan jumlah pada batch tidak valid.';
    end if;
    v_item_id := (v_row->>'item_id')::uuid;
    v_jumlah := (v_row->>'jumlah')::integer;
    v_tanggal := coalesce(nullif(v_row->>'tanggal', '')::date, p_tanggal);
    if v_tanggal is null or v_tanggal > (statement_timestamp() at time zone 'Asia/Jakarta')::date then
      raise exception using errcode = '22007', message = 'Tanggal barang masuk tidak boleh di masa depan.';
    end if;
  end loop;

  -- Lock items consistently to serialize batch writes against stock-sensitive operations.
  for v_item_id in
    select distinct (e.value->>'item_id')::uuid
    from jsonb_array_elements(p_rows) as e(value)
    order by 1
  loop
    perform i.id from public.items i where i.id = v_item_id and i.aktif for update;
    if not found then
      raise exception using errcode = '23503', message = 'Barang tidak ditemukan atau tidak aktif.';
    end if;
  end loop;

  for v_row in select value from jsonb_array_elements(p_rows)
  loop
    v_item_id := (v_row->>'item_id')::uuid;
    v_jumlah := (v_row->>'jumlah')::integer;
    v_tanggal := coalesce(nullif(v_row->>'tanggal', '')::date, p_tanggal);
    insert into public.stock_in (tanggal, item_id, jumlah, keterangan, admin_id, batch_id)
    values (v_tanggal, v_item_id, v_jumlah, nullif(btrim(v_row->>'keterangan'), ''), p_admin_id, v_batch_id);
    v_count := v_count + 1;
  end loop;

  v_existing_result := jsonb_build_object('batch_id', v_batch_id, 'inserted', v_count, 'duplicate', false);
  update public.stock_in_batches set result = v_existing_result where id = v_batch_id;
  return v_existing_result;
end;
$$;
revoke all on function public.admin_stock_in_batch(uuid, uuid, text, date, jsonb)
  from public, anon, authenticated;
grant execute on function public.admin_stock_in_batch(uuid, uuid, text, date, jsonb)
  to service_role;

create or replace function public.admin_void_stock_in(
  p_admin_id uuid,
  p_stock_in_id uuid,
  p_alasan text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_item_id uuid;
  v_stock_in public.stock_in%rowtype;
  v_stock_before bigint;
begin
  if p_admin_id is null or not exists (
    select 1 from public.admins a where a.user_id = p_admin_id
  ) then
    raise exception using errcode = '42501', message = 'Admin tidak valid.';
  end if;
  if nullif(btrim(p_alasan), '') is null then
    raise exception using errcode = '22023', message = 'Alasan pembatalan wajib diisi.';
  end if;

  select s.item_id into v_item_id from public.stock_in s where s.id = p_stock_in_id;
  if v_item_id is null then
    raise exception using errcode = 'P0002', message = 'Barang masuk tidak ditemukan.';
  end if;
  perform i.id from public.items i where i.id = v_item_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Barang tidak ditemukan.';
  end if;
  select s.* into v_stock_in from public.stock_in s where s.id = p_stock_in_id for update;
  if v_stock_in.id is null then
    raise exception using errcode = 'P0002', message = 'Barang masuk tidak ditemukan.';
  end if;
  if v_stock_in.voided_at is not null then
    return jsonb_build_object('voided', false, 'duplicate', true);
  end if;

  v_stock_before := private.stock_on_hand(v_item_id);
  if v_stock_before < v_stock_in.jumlah then
    raise exception using errcode = '23514', message = 'Pembatalan ditolak karena stok akan menjadi negatif.';
  end if;

  update public.stock_in
  set voided_at = statement_timestamp(), voided_by = p_admin_id, void_reason = btrim(p_alasan)
  where id = p_stock_in_id;
  return jsonb_build_object('voided', true, 'duplicate', false);
end;
$$;
revoke all on function public.admin_void_stock_in(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.admin_void_stock_in(uuid, uuid, text) to service_role;
