-- Fondasi database SalapaQC. Jalankan file ini satu kali di SQL Editor Supabase.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to service_role;

create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.items (
  id uuid primary key default gen_random_uuid(),
  nama text not null check (length(btrim(nama)) between 1 and 160),
  satuan text not null check (satuan in ('BUK', 'PCS', 'PACK', 'RIM', 'LBR', 'SET', 'ROLL', 'BOT')),
  stok_minimum integer not null default 0 check (stok_minimum >= 0),
  aktif boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index items_nama_ci_uq on public.items (lower(btrim(nama)));

create table public.stock_in (
  id uuid primary key default gen_random_uuid(),
  tanggal date not null,
  item_id uuid not null references public.items (id) on delete restrict,
  jumlah integer not null check (jumlah > 0),
  keterangan text,
  admin_id uuid not null references public.admins (user_id) on delete restrict,
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  voided_by uuid references public.admins (user_id) on delete restrict,
  void_reason text,
  check ((voided_at is null and voided_by is null and void_reason is null)
      or (voided_at is not null and voided_by is not null and void_reason is not null
          and length(btrim(void_reason)) > 0))
);
create index stock_in_item_date_idx on public.stock_in (item_id, tanggal) where voided_at is null;

create table public.withdrawal_requests (
  id uuid primary key default gen_random_uuid(),
  idempotency_key uuid not null unique,
  created_at timestamptz not null default now()
);

create table public.withdrawals (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.withdrawal_requests (id) on delete restrict,
  tanggal date not null,
  bagian text not null check (bagian in ('BISCUIT', 'CANDY', 'PM', 'RM', 'LAB')),
  shift smallint not null check (shift in (1, 2, 3)),
  nama text not null check (length(btrim(nama)) between 1 and 160),
  nik text not null check (length(btrim(nik)) between 1 and 80),
  item_id uuid not null references public.items (id) on delete restrict,
  jumlah integer not null check (jumlah > 0),
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  voided_by uuid references public.admins (user_id) on delete restrict,
  void_reason text,
  check ((voided_at is null and voided_by is null and void_reason is null)
      or (voided_at is not null and voided_by is not null and void_reason is not null
          and length(btrim(void_reason)) > 0)),
  unique (request_id, item_id)
);
create index withdrawals_item_date_idx on public.withdrawals (item_id, tanggal) where voided_at is null;
create index withdrawals_nik_idx on public.withdrawals (nik);
create index withdrawals_bagian_shift_date_idx on public.withdrawals (bagian, shift, tanggal) where voided_at is null;

create table public.adjustments (
  id uuid primary key default gen_random_uuid(),
  tanggal date not null,
  item_id uuid not null references public.items (id) on delete restrict,
  jumlah integer not null check (jumlah <> 0),
  alasan text not null check (length(btrim(alasan)) > 0),
  admin_id uuid not null references public.admins (user_id) on delete restrict,
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  voided_by uuid references public.admins (user_id) on delete restrict,
  void_reason text,
  check ((voided_at is null and voided_by is null and void_reason is null)
      or (voided_at is not null and voided_by is not null and void_reason is not null
          and length(btrim(void_reason)) > 0))
);
create index adjustments_item_date_idx on public.adjustments (item_id, tanggal) where voided_at is null;

-- Seluruh tabel di public tertutup untuk anon/authenticated. Server memakai secret key.
alter table public.admins enable row level security;
alter table public.items enable row level security;
alter table public.stock_in enable row level security;
alter table public.withdrawal_requests enable row level security;
alter table public.withdrawals enable row level security;
alter table public.adjustments enable row level security;

revoke all on table public.admins, public.items, public.stock_in,
  public.withdrawal_requests, public.withdrawals, public.adjustments
  from public, anon, authenticated;
grant select, insert, update, delete on table public.admins, public.items,
  public.stock_in, public.withdrawal_requests, public.withdrawals, public.adjustments
  to service_role;

create or replace function private.stock_on_hand(p_item_id uuid)
returns bigint
language sql
stable
security invoker
set search_path = ''
as $$
  select
    coalesce((select sum(s.jumlah)::bigint from public.stock_in s
      where s.item_id = p_item_id and s.voided_at is null), 0)
    - coalesce((select sum(w.jumlah)::bigint from public.withdrawals w
      where w.item_id = p_item_id and w.voided_at is null), 0)
    + coalesce((select sum(a.jumlah)::bigint from public.adjustments a
      where a.item_id = p_item_id and a.voided_at is null), 0);
$$;
revoke all on function private.stock_on_hand(uuid) from public, anon, authenticated;
grant execute on function private.stock_on_hand(uuid) to service_role;

create or replace function private.reject_future_transaction_date()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.tanggal > (statement_timestamp() at time zone 'Asia/Jakarta')::date then
    raise exception using errcode = '22007', message = 'Tanggal transaksi tidak boleh di masa depan.';
  end if;
  return new;
end;
$$;
revoke all on function private.reject_future_transaction_date() from public, anon, authenticated;
grant execute on function private.reject_future_transaction_date() to service_role;

create trigger stock_in_reject_future_date before insert or update of tanggal on public.stock_in
  for each row execute function private.reject_future_transaction_date();
create trigger withdrawals_reject_future_date before insert or update of tanggal on public.withdrawals
  for each row execute function private.reject_future_transaction_date();
create trigger adjustments_reject_future_date before insert or update of tanggal on public.adjustments
  for each row execute function private.reject_future_transaction_date();

-- Dipanggil hanya dari server dengan SUPABASE_SECRET_KEY. Mengunci semua barang
-- dalam urutan UUID konsisten, menghitung stok, lalu menyimpan seluruh keranjang atomik.
create or replace function public.submit_withdrawals(
  p_idempotency_key uuid,
  p_tanggal date,
  p_bagian text,
  p_shift smallint,
  p_nama text,
  p_nik text,
  p_items jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_request_id uuid;
  v_inserted_id uuid;
  v_item_id uuid;
  v_item jsonb;
  v_quantity integer;
begin
  if p_tanggal < (statement_timestamp() at time zone 'Asia/Jakarta')::date - 1
      or p_tanggal > (statement_timestamp() at time zone 'Asia/Jakarta')::date then
    raise exception using errcode = '22007', message = 'Pengambilan publik hanya boleh bertanggal hari ini atau kemarin.';
  end if;
  if p_bagian not in ('BISCUIT', 'CANDY', 'PM', 'RM', 'LAB')
      or p_shift not in (1, 2, 3)
      or length(btrim(p_nama)) = 0 or length(btrim(p_nik)) = 0
      or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception using errcode = '22023', message = 'Data pengambilan tidak valid.';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) as e(value)
    where not (e.value ? 'item_id' and e.value ? 'jumlah')
      or (e.value->>'jumlah') !~ '^[1-9][0-9]*$'
  ) or (select count(*) from jsonb_array_elements(p_items)) <>
       (select count(distinct (value->>'item_id')::uuid) from jsonb_array_elements(p_items)) then
    raise exception using errcode = '22023', message = 'Daftar barang tidak valid atau barang terduplikasi.';
  end if;

  insert into public.withdrawal_requests (idempotency_key)
  values (p_idempotency_key)
  on conflict (idempotency_key) do nothing
  returning id into v_inserted_id;
  if v_inserted_id is null then
    select r.id into v_request_id from public.withdrawal_requests r
      where r.idempotency_key = p_idempotency_key;
    return v_request_id;
  end if;
  v_request_id := v_inserted_id;

  for v_item_id in
    select distinct (e.value->>'item_id')::uuid
    from jsonb_array_elements(p_items) as e(value)
    order by 1
  loop
    perform i.id from public.items i where i.id = v_item_id and i.aktif for update;
    if not found then
      raise exception using errcode = '23503', message = 'Barang tidak ditemukan atau tidak aktif.';
    end if;
  end loop;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_item_id := (v_item->>'item_id')::uuid;
    v_quantity := (v_item->>'jumlah')::integer;
    if private.stock_on_hand(v_item_id) < v_quantity then
      raise exception using errcode = '23514', message = 'Stok tidak mencukupi untuk salah satu barang.';
    end if;
  end loop;

  insert into public.withdrawals (request_id, tanggal, bagian, shift, nama, nik, item_id, jumlah)
  select v_request_id, p_tanggal, p_bagian, p_shift, btrim(p_nama), btrim(p_nik),
    (e.value->>'item_id')::uuid, (e.value->>'jumlah')::integer
  from jsonb_array_elements(p_items) as e(value);
  return v_request_id;
end;
$$;
revoke all on function public.submit_withdrawals(uuid, date, text, smallint, text, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.submit_withdrawals(uuid, date, text, smallint, text, text, jsonb)
  to service_role;
