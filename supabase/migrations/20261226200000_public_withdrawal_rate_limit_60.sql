-- Naikkan kapasitas jaringan bersama kantor menjadi 60 request per 10 menit.
alter table public.public_withdrawal_rate_limits
  drop constraint if exists public_withdrawal_rate_limits_request_count_check;
alter table public.public_withdrawal_rate_limits
  add constraint public_withdrawal_rate_limits_request_count_check
  check (request_count between 1 and 60);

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
     or current_limit.request_count < 60
  returning true into v_allowed;

  return coalesce(v_allowed, false);
end;
$$;

revoke all on function public.consume_public_withdrawal_rate_limit(text) from public, anon, authenticated;
grant execute on function public.consume_public_withdrawal_rate_limit(text) to service_role;
