-- Data contoh opsional untuk tahap lokal/dev. Jalankan setelah migrasi.
-- Nama barang dibuat unik agar file ini dapat dijalankan ulang.
insert into public.items (nama, satuan, stok_minimum, aktif)
values
  ('Contoh - Kertas A4', 'RIM', 2, true),
  ('Contoh - Label Pallet', 'ROLL', 3, true)
on conflict do nothing;
