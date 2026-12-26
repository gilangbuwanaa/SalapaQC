# SalapaQC

## Tahap 1 — menjalankan fondasi

### Prasyarat

- Node.js 20.9 atau lebih baru dan npm.
- Proyek Supabase yang masih kosong atau khusus development.
- Isi `.env.local` dengan tiga kunci berikut (jangan commit file ini):

  ```dotenv
  NEXT_PUBLIC_SUPABASE_URL=
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
  SUPABASE_SECRET_KEY=
  ```

  `.env.example` menyediakan nama variabel tanpa nilainya. Publishable key boleh
  dipakai browser; `SUPABASE_SECRET_KEY` hanya dibaca modul server.

### Urutan setup Supabase manual

1. Di Supabase Dashboard, buka **SQL Editor** dan jalankan seluruh isi
   `supabase/migrations/20261226120000_initial_schema.sql` satu kali.
2. Jalankan `supabase/seed.sql` bila ingin menambahkan dua barang contoh.
   Seed hanya membuat barang tanpa stok awal.
3. Jangan menjalankan migrasi ini ulang pada proyek yang sudah memiliki tabel
   SalapaQC. Untuk mengulang percobaan, gunakan proyek development baru.

Migrasi membuat tabel barang dan transaksi, indeks, RLS yang menolak akses
langsung `anon`/`authenticated`, validasi tanggal masa depan dengan zona
`Asia/Jakarta`, perhitungan stok, serta RPC pengambilan yang mengunci barang
secara berurutan dan menyimpan semua barang dalam satu transaksi.

### Jalankan aplikasi

```powershell
npm ci
npm run dev
```

Buka <http://localhost:3000>. Halaman fondasi menampilkan status SalapaQC.
Verifikasi kode lokal:

```powershell
npm run lint
npm run typecheck
npm test
```

Runner yang dipilih adalah Vitest untuk logika aplikasi; tes awal menghitung
stok, mengabaikan transaksi batal, dan menolak jumlah tidak valid. Pengujian
integrasi konkurensi dan akses admin akan ditambahkan pada tahap transaksi dan
login, karena harus berjalan terhadap database Supabase khusus test.

### Admin pertama (setelah tabel `admins` tersedia)

Buat user email/password di **Supabase Dashboard → Authentication → Users**.
Lalu jalankan sekali di SQL Editor, ganti alamat email dengan email user itu:

```sql
insert into public.admins (user_id)
select id from auth.users where lower(email) = lower('admin@example.com')
on conflict (user_id) do nothing;
```

Untuk memulihkan akses, buat/atur ulang user lewat Supabase Dashboard dan
pastikan UUID user yang benar ada di `public.admins`. Jangan membuat alur
pendaftaran publik.

## Tahap 2 — admin dan Master Barang

Setelah migrasi awal di atas sudah diterapkan, jalankan migrasi baru
`supabase/migrations/20261226160000_admin_item_import.sql` satu kali melalui
SQL Editor. Migrasi ini menambahkan RPC impor per baris; jangan jalankan ulang
migrasi awal.

Jalankan `npm ci` dan `npm run dev`, lalu buka <http://localhost:3000/admin/login>.
Masuk memakai email/password yang dibuat di Supabase Dashboard. Hanya user yang
UUID-nya tercatat di `public.admins` dapat melihat atau mengubah Master Barang.
Tidak ada halaman pendaftaran. Template `.xlsx` tersedia setelah login di
Master Barang; kolomnya `nama`, `satuan`, `stok_minimum`, dan `stok_awal`.
Nilai stok kosong berarti nol. Barang dengan stok awal positif dicatat sebagai
transaksi barang masuk. Impor menerima maksimal 2 MB dan 1.000 baris data,
dengan hasil dan kesalahan ditampilkan per baris.

## Tahap 3 — Barang Masuk

Sesudah migrasi awal dan migrasi Tahap 2 diterapkan, jalankan
`supabase/migrations/20261226170000_stock_in_batches_and_void.sql` satu kali
melalui SQL Editor. Migrasi ini menambahkan pencatatan batch atomik, idempotensi
form dan hash file, serta pembatalan yang memeriksa agar stok tidak negatif.

Setelah login admin, buka menu **Barang Masuk**. Input manual menerima beberapa
baris dalam satu batch. Impor Excel menyediakan template, pratinjau, dan pesan
kesalahan per baris; seluruh baris valid disimpan bersama. Riwayat dapat difilter
menurut tanggal dan barang. Alasan pembatalan wajib diisi. Tanggal hari ini
dihitung dalam zona `Asia/Jakarta`; tanggal masa depan ditolak.

## Hapus Master Barang

Jalankan migrasi `supabase/migrations/20261226180000_admin_delete_item.sql`
satu kali di SQL Editor setelah migrasi awal. Di Master Barang, **Hapus**
meminta konfirmasi nama barang. Database menolak penghapusan jika ada baris di
`stock_in`, `withdrawals`, atau `adjustments`, termasuk transaksi batal. Dalam
kondisi itu gunakan **Nonaktifkan** agar barang tidak dipakai lagi dan riwayat
tetap tersedia.

## Tahap 4 — Form Pengambilan Publik

Setelah migrasi Tahap 1, jalankan migrasi baru
`supabase/migrations/20261226190000_public_withdrawal_api.sql` satu kali di
SQL Editor. Migrasi ini menyediakan daftar barang yang dibatasi ke id, nama,
satuan, dan stok tersedia, serta limiter berbasis database agar batas tetap
konsisten antar instance Vercel. Endpoint pengambilan memakai RPC atomik pada
migrasi awal; jangan ubah atau jalankan ulang migrasi lama.

Untuk jaringan kantor dengan IP publik bersama, limiter awalnya 10 permintaan
per 10 menit. Jalankan migrasi tambahan
`supabase/migrations/20261226200000_public_withdrawal_rate_limit_60.sql` untuk
menaikkannya menjadi 60 permintaan per 10 menit per IP. Percobaan tidak valid
dan kirim ulang juga dihitung. Jika batas tercapai, form menampilkan batas dan
masa tunggu maksimal 10 menit.

Buka `/ambil` atau pilih **Form pengambilan** dari halaman home. Form menerima
tanggal hari ini/kemarin, bagian, shift, nama, NIK, dan beberapa barang. Tombol
dinonaktifkan selama pengiriman, dan setiap pengajuan memakai kunci idempotensi
agar pengiriman ulang tidak menggandakan transaksi. Nama/NIK tidak dikembalikan
oleh endpoint publik atau tersedia melalui akses database anon.

### Integrasi test dengan database khusus

Jangan isi `.env.local` untuk test integrasi. Siapkan proyek Supabase khusus
test, terapkan migrasi yang diperlukan sampai dengan migrasi Tahap 5, buat user
test di Auth, lalu masukkan UUID-nya ke `public.admins`. Buat file lokal
`.env.integration.local` (sudah diabaikan Git) dengan variabel berikut:

```dotenv
SALAPAQC_TEST_DB_LABEL=nama-proyek-test
SALAPAQC_TEST_SUPABASE_URL=
SALAPAQC_TEST_SUPABASE_PUBLISHABLE_KEY=
SALAPAQC_TEST_SUPABASE_SECRET_KEY=
SALAPAQC_TEST_ADMIN_ID=
```

Label harus jelas menunjukkan database test dan tidak boleh mengandung
`production` atau `prod`. Jalankan `npm run test:integration`. Test membuat
fixture barang bernama `SalapaQC-ITEST-*`, transaksi stok masuk/pengambilan,
penyesuaian dan satu baris limiter, lalu membersihkannya lewat `afterAll`:
pengambilan, parent request, penyesuaian, stok masuk, barang, dan hash limiter. Jika proses terhenti
sebelum selesai, hapus fixture tersisa dari database khusus test dengan filter
`nama` atau `keterangan` yang diawali `SalapaQC-ITEST-`; hapus dahulu baris
`withdrawals`, lalu `withdrawal_requests` yang tidak lagi direferensikan,
`adjustments`, `stock_in`, dan `items`. Jangan arahkan test ini ke production.

## Tahap 5 — Riwayat Pengambilan dan Penyesuaian Stok

Di proyek utama dan proyek Supabase khusus test, jalankan migrasi baru
`supabase/migrations/20261226210000_withdrawal_history_and_adjustments.sql`
setelah migrasi Tahap 4 dan migrasi limiter 60 permintaan. Jangan ubah atau
jalankan ulang migrasi sebelumnya. Migrasi ini menambahkan kunci idempotensi
untuk penyesuaian dan RPC admin untuk membatalkan transaksi pengambilan serta
mencatat penyesuaian stok secara atomik.

Admin membuka **Riwayat Pengambilan** untuk mencari nama/NIK dan memfilter
tanggal, bagian, shift, serta barang. Daftar memakai pagination 50 transaksi.
Pembatalan meminta alasan dan menyimpan transaksi beserta identitas admin,
waktu, serta alasannya; pembatalan mengembalikan jumlah itu ke stok dan klik
ulang tidak mengubah stok lagi.

Di **Penyesuaian Stok**, admin dapat menambah atau mengurangi stok dengan
alasan wajib untuk stock opname, barang rusak, barang hilang, atau lainnya.
Tanggal lampau diperbolehkan, tanggal masa depan ditolak, dan database menolak
penyesuaian yang membuat stok negatif. Kunci idempotensi mencegah klik atau
kirim ulang membuat perubahan kedua.

Untuk menjalankan integrasi Tahap 5, database khusus test harus memiliki seluruh
migrasi sampai Tahap 5 dan user `SALAPAQC_TEST_ADMIN_ID` tercatat sebagai admin.
Test membuat fixture dengan prefix `SalapaQC-ITEST-*`, termasuk adjustment,
dan membersihkannya di akhir. Jika proses terhenti, hapus baris `withdrawals`,
`withdrawal_requests` terkait, `adjustments`, `stock_in`, lalu `items` dengan
nama/keterangan fixture tersebut.

## Tahap 6 — Rekapitulasi, Dashboard, dan Ekspor

Jalankan migrasi baru
`supabase/migrations/20261226220000_admin_reports_and_dashboard.sql` pada
proyek utama dan proyek Supabase khusus test, setelah migrasi Tahap 5.
Migrasi lama tidak perlu diubah. RPC rekap menghitung pergerakan dan saldo di
Postgres lalu mengembalikan satu hasil JSON, sehingga hasil tidak terpotong
batas 1.000 baris Data API. Semua perhitungan mengabaikan transaksi batal.

Dashboard menghitung barang aktif, stok menipis/habis, dan jumlah transaksi
aktif hari ini berdasarkan tanggal `Asia/Jakarta`. Rekap default ke bulan
berjalan dan menerima filter periode serta barang. Ekspor Excel memakai filter
yang sama dan memuat rekap stok, keluar per bagian, serta keluar per shift.

Integration test Tahap 6 memverifikasi formula stok dan pengecualian transaksi
batal. Test melakukan preflight migrasi sebelum membuat fixture. Setelah migrasi
Tahap 6 dijalankan pada database test, jalankan `npm run test:integration`;
fixture dibersihkan lewat `afterAll` seperti dijelaskan di atas.
