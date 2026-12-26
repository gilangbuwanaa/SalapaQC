-- Tahap 2: impor barang per baris dalam transaksi, termasuk pencatatan stok awal.
-- Fungsi ini hanya boleh dipanggil server setelah identitas admin diverifikasi.
create or replace function public.admin_import_items(
  p_admin_id uuid,
  p_rows jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_row jsonb;
  v_row_number integer := 0;
  v_nama text;
  v_satuan text;
  v_stok_minimum integer;
  v_stok_awal integer;
  v_item_id uuid;
  v_result jsonb := '[]'::jsonb;
begin
  if p_admin_id is null or not exists (
    select 1 from public.admins a where a.user_id = p_admin_id
  ) then
    raise exception using errcode = '42501', message = 'Admin tidak valid.';
  end if;

  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception using errcode = '22023', message = 'Data impor harus berupa array.';
  end if;
  if jsonb_array_length(p_rows) > 1000 then
    raise exception using errcode = '22023', message = 'Impor harus berisi maksimal 1.000 baris.';
  end if;

  for v_row in select value from jsonb_array_elements(p_rows)
  loop
    v_row_number := v_row_number + 1;
    begin
      v_nama := nullif(btrim(v_row->>'nama'), '');
      v_satuan := upper(btrim(coalesce(v_row->>'satuan', '')));
      v_stok_minimum := coalesce(nullif(btrim(v_row->>'stok_minimum'), '')::integer, 0);
      v_stok_awal := coalesce(nullif(btrim(v_row->>'stok_awal'), '')::integer, 0);

      if v_nama is null or length(v_nama) > 160 then
        raise exception using errcode = '22023', message = 'Nama wajib diisi (maksimal 160 karakter).';
      end if;
      if v_satuan not in ('BUK', 'PCS', 'PACK', 'RIM', 'LBR', 'SET', 'ROLL', 'BOT') then
        raise exception using errcode = '22023', message = 'Satuan tidak dikenal.';
      end if;
      if v_stok_minimum < 0 or v_stok_awal < 0 then
        raise exception using errcode = '22023', message = 'Stok minimum dan stok awal tidak boleh negatif.';
      end if;

      insert into public.items (nama, satuan, stok_minimum, aktif)
      values (v_nama, v_satuan, v_stok_minimum, true)
      returning id into v_item_id;

      if v_stok_awal > 0 then
        insert into public.stock_in (tanggal, item_id, jumlah, keterangan, admin_id)
        values ((statement_timestamp() at time zone 'Asia/Jakarta')::date,
          v_item_id, v_stok_awal, 'Stok awal dari impor Excel', p_admin_id);
      end if;

      v_result := v_result || jsonb_build_array(jsonb_build_object(
        'row', v_row_number, 'ok', true, 'nama', v_nama
      ));
    exception
      when unique_violation then
        v_result := v_result || jsonb_build_array(jsonb_build_object(
          'row', v_row_number, 'ok', false, 'message', 'Nama barang sudah terdaftar (termasuk beda kapitalisasi).'
        ));
      when others then
        v_result := v_result || jsonb_build_array(jsonb_build_object(
          'row', v_row_number, 'ok', false, 'message', sqlerrm
        ));
    end;
  end loop;

  return v_result;
end;
$$;

revoke all on function public.admin_import_items(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.admin_import_items(uuid, jsonb) to service_role;
