create or replace function public.admin_inventory_report(p_admin_id uuid, p_from date, p_to date, p_item_id uuid default null::uuid)
 returns jsonb
 language plpgsql
 stable
 set search_path to ''
as $function$
declare
  v_items jsonb;
  v_by_department jsonb;
  v_by_shift jsonb;
  v_today date := (statement_timestamp() at time zone 'Asia/Jakarta')::date;
begin
  if p_admin_id is null or not exists (
    select 1 from public.admins a where a.user_id = p_admin_id
  ) then
    raise exception using errcode = '42501', message = 'Admin tidak valid.';
  end if;
  if p_from is null or p_to is null or p_from > p_to or p_to > v_today then
    raise exception using errcode = '22007', message = 'Periode rekap tidak valid atau memuat tanggal masa depan.';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'item_id', r.item_id,
    'barang', r.nama,
    'satuan', r.satuan,
    'stok_awal', r.stok_awal,
    'masuk', r.masuk,
    'keluar', r.keluar,
    'penyesuaian', r.penyesuaian,
    'stok_akhir', r.stok_awal + r.masuk - r.keluar + r.penyesuaian,
    'status', case
      when r.stok_awal + r.masuk - r.keluar + r.penyesuaian <= 0 then 'Habis'
      when r.stok_minimum > 0 and r.stok_awal + r.masuk - r.keluar + r.penyesuaian <= r.stok_minimum then 'Menipis'
      else 'Aman'
    end,
    'keterangan', r.keterangan
  ) order by r.nama), '[]'::jsonb)
  into v_items
  from (
    select i.id as item_id, i.nama, i.satuan, i.stok_minimum,
      coalesce(si_before.total, 0) - coalesce(w_before.total, 0) + coalesce(a_before.total, 0) as stok_awal,
      coalesce(si_period.total, 0) as masuk,
      coalesce(w_period.total, 0) as keluar,
      coalesce(a_period.total, 0) as penyesuaian,
      coalesce(si_period.keterangan, '') as keterangan
    from public.items i
    left join lateral (
      select sum(s.jumlah)::bigint as total from public.stock_in s
      where s.item_id = i.id and s.voided_at is null and s.tanggal < p_from
    ) si_before on true
    left join lateral (
      select sum(w.jumlah)::bigint as total from public.withdrawals w
      where w.item_id = i.id and w.voided_at is null and w.tanggal < p_from
    ) w_before on true
    left join lateral (
      select sum(a.jumlah)::bigint as total from public.adjustments a
      where a.item_id = i.id and a.voided_at is null and a.tanggal < p_from
    ) a_before on true
    left join lateral (
      select sum(s.jumlah)::bigint as total,
        string_agg(distinct btrim(s.keterangan), '; ' order by btrim(s.keterangan))
          filter (where btrim(s.keterangan) <> '') as keterangan
      from public.stock_in s
      where s.item_id = i.id and s.voided_at is null and s.tanggal between p_from and p_to
    ) si_period on true
    left join lateral (
      select sum(w.jumlah)::bigint as total from public.withdrawals w
      where w.item_id = i.id and w.voided_at is null and w.tanggal between p_from and p_to
    ) w_period on true
    left join lateral (
      select sum(a.jumlah)::bigint as total from public.adjustments a
      where a.item_id = i.id and a.voided_at is null and a.tanggal between p_from and p_to
    ) a_period on true
    where p_item_id is null or i.id = p_item_id
  ) r;

  select coalesce(jsonb_agg(jsonb_build_object(
    'item_id', g.item_id, 'barang', g.nama, 'satuan', g.satuan,
    'bagian', g.bagian, 'keluar', g.keluar
  ) order by g.nama, g.bagian), '[]'::jsonb)
  into v_by_department
  from (
    select i.id as item_id, i.nama, i.satuan, w.bagian, sum(w.jumlah)::bigint as keluar
    from public.withdrawals w
    join public.items i on i.id = w.item_id
    where w.voided_at is null and w.tanggal between p_from and p_to
      and (p_item_id is null or w.item_id = p_item_id)
    group by i.id, i.nama, i.satuan, w.bagian
  ) g;

  select coalesce(jsonb_agg(jsonb_build_object(
    'item_id', g.item_id, 'barang', g.nama, 'satuan', g.satuan,
    'shift', g.shift, 'keluar', g.keluar
  ) order by g.nama, g.shift), '[]'::jsonb)
  into v_by_shift
  from (
    select i.id as item_id, i.nama, i.satuan, w.shift, sum(w.jumlah)::bigint as keluar
    from public.withdrawals w
    join public.items i on i.id = w.item_id
    where w.voided_at is null and w.tanggal between p_from and p_to
      and (p_item_id is null or w.item_id = p_item_id)
    group by i.id, i.nama, i.satuan, w.shift
  ) g;

  return jsonb_build_object('items', v_items, 'per_bagian', v_by_department, 'per_shift', v_by_shift);
end;
$function$;
