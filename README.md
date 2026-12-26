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
