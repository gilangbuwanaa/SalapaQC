-- Tahap 4: data katalog publik terbatas dan rate limit bersama lintas instance Vercel.
create table public.public_withdrawal_rate_limits (
  subject_hash text primary key check (subject_hash ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz not null,
  request_count integer not null check (request_count between 1 and 10),
  updated_at timestamptz not null default statement_timestamp()
);
create index public_withdrawal_rate_limits_updated_idx
  on public.public_withdrawal_rate_limits (updated_at);
alter table public.public_withdrawal_rate_limits enable row level security;
revoke all on table public.public_withdrawal_rate_limits from public, anon, authenticated;
grant select, insert, update, delete on table public.public_withdrawal_rate_limits to service_role;

create or replace function public.public_available_items()
returns table (id uuid, nama text, satuan text, stok_tersedia bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select i.id, i.nama, i.satuan, private.stock_on_hand(i.id) as stok_tersedia
  from public.items i
  where i.aktif
  order by i.nama;
$$;
revoke all on function public.public_available_items() from public, anon, authenticated;
grant execute on function public.public_available_items() to service_role;

-- Satu row per HMAC IP, 10 permintaan per jendela tetap 10 menit.
-- Database menyimpan hash saja; tidak menyimpan alamat IP mentah.
create or replace function public.consume_public_withdrawal_rate_limit(p_subject_hash text)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_now timestamptz := statement_timestamp();
  v_allowed boolean;
begin
  if p_subject_hash is null or p_subject_hash !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = '22023', message = 'Rate limit subject tidak valid.';
  end if;

  insert into public.public_withdrawal_rate_limits as current_limit
    (subject_hash, window_started_at, request_count, updated_at)
  values (p_subject_hash, v_now, 1, v_now)
  on conflict (subject_hash) do update
  set window_started_at = case
        when current_limit.window_started_at <= v_now - interval '10 minutes' then v_now
        else current_limit.window_started_at
      end,
      request_count = case
        when current_limit.window_started_at <= v_now - interval '10 minutes' then 1
        else current_limit.request_count + 1
      end,
      updated_at = v_now
  where current_limit.window_started_at <= v_now - interval '10 minutes'
     or current_limit.request_count < 10
  returning true into v_allowed;

  return coalesce(v_allowed, false);
end;
$$;
revoke all on function public.consume_public_withdrawal_rate_limit(text) from public, anon, authenticated;
grant execute on function public.consume_public_withdrawal_rate_limit(text) to service_role;
