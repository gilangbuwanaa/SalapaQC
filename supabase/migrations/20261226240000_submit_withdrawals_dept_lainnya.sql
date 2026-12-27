CREATE OR REPLACE FUNCTION public.submit_withdrawals(p_idempotency_key uuid, p_tanggal date, p_bagian text, p_shift smallint, p_nama text, p_nik text, p_items jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
  if p_bagian not in ('BISCUIT', 'CANDY', 'PM', 'RM', 'LAB', 'DEPT LAINNYA')
      or p_shift not in (0, 1, 2, 3)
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
$function$;
