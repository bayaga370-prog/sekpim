# Hardening Keamanan Sekpim

Dokumen ini memuat checklist hardening, konfigurasi production, dan hasil audit keamanan untuk aplikasi Sekpim.

## Tech stack yang diaudit

- Next.js 15 (App Router, Server Components, Server Actions, middleware Edge)
- React 19 (keluaran teks di-escape otomatis; tidak ada `dangerouslySetInnerHTML`)
- Prisma ORM + PostgreSQL
- Autentikasi sesi sendiri: cookie `HttpOnly`, token acak 32 byte, hash token SHA-256 di database, password scrypt
- Penyimpanan berkas lokal `storage/` (di luar `public/`)
- Ekstraksi PDF `pdfjs-dist`, OCR `tesseract.js` + `@napi-rs/canvas` dalam child process
- Pembuatan PDF `pdfkit`, DOCX `docx`

## 1. Checklist hardening kode

### Validasi input
- [x] Semua field form divalidasi ulang di server; panjang field dibatasi dan tipe diperiksa.
- [x] ID database wajib bilangan bulat positif (`idPositif`), bukan `Number()` bebas.
- [x] Status, arah surat, jenis kertas, dan format surat memakai whitelist nilai.
- [x] JSON `variabel` dan `format` diparse aman, dibatasi ukuran, dan dinormalisasi.
- [x] Query string `galat` dibatasi panjangnya dan tidak didekode ulang dengan `decodeURIComponent`.
- [ ] Bila menambah integrasi baru, validasi semua URL, path, dan header dari pengguna di server.

### Query database
- [x] Semua query memakai Prisma parameterized.
- [x] Raw query penomoran memakai tagged template `$queryRaw` dengan parameter terikat (`FOR UPDATE`), bukan `$queryRawUnsafe`.
- [x] Transaksi dan constraint unik menjaga nomor surat dari balapan.
- [ ] Jangan menambah `$queryRawUnsafe`/`$executeRawUnsafe`; review setiap raw query baru.

### Autentikasi dan sesi
- [x] Password disimpan dengan scrypt + garam acak per pengguna; verifikasi memakai `timingSafeEqual`.
- [x] Username tidak ada tetap menjalankan scrypt dengan hash palsu agar waktu respons seragam.
- [x] Token sesi acak 32 byte; database hanya menyimpan hash SHA-256 token.
- [x] Cookie `HttpOnly`, `SameSite=Lax`, `Secure` di production, `Path=/`, kedaluwarsa 7 hari.
- [x] Logout menghapus sesi di database dan mengosongkan cookie dengan atribut yang sama.
- [x] Brute force dibatasi per IP (8 gagal/15 menit) dan per username (20 gagal/15 menit), dicatat di `LoginAttempt`.
- [x] IP klien diambil dari kanan `X-Forwarded-For` sesuai `TRUST_PROXY_HOPS`; nilai palsu di sisi kiri diabaikan.
- [x] Hak akses server action dan route API memeriksa sesi ke database.
- [ ] Ganti password akun default setelah instalasi; jangan pernah memakai `Sekpim#2026` di production.

### RBAC / otorisasi
- [x] Kolom `Pengguna.peran` dengan nilai `ADMIN` atau `OPERATOR`.
- [x] Setiap Server Action memanggil `wajibAksi(...)`: sesi valid, asal permintaan sah, dan peran diizinkan.
- [x] Aksi khusus admin: pengaturan situs, jenis surat, kop/TTD, ubah nomor, hapus agenda, re-ekstrak semua arsip.
- [x] Aksi operasional: unggah arsip, tinjau surat masuk, terbitkan surat, ubah status, tambah agenda.
- [x] Halaman `/jenis`, `/kop-ttd`, `/pengaturan` memeriksa peran `ADMIN`; menu admin disembunyikan untuk operator.
- [x] Route API memeriksa sesi valid; semua berkas hanya bisa diakses setelah login.
- [ ] Tambahkan manajemen pengguna/role sebelum memberi akun `OPERATOR` ke pengguna nyata.
- [ ] Terapkan prinsip least privilege pada akun database production (bukan superuser) dan proses aplikasi (user non-root).

### Sanitasi output / XSS
- [x] React merender data sebagai teks; tidak ada `dangerouslySetInnerHTML`.
- [x] `teksKeHtml` meng-escape `& < > " '` sebelum membentuk HTML.
- [x] CSP nonce di production (`script-src 'self' 'nonce-...' 'strict-dynamic'`), `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'`.
- [x] Header `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, COOP, CORP.
- [x] Pesan error query tidak memakai `decodeURIComponent` ganda (mencegah error 500 dan refleksi berlebih).
- [ ] Bila kelak merender HTML dari database, wajib sanitasi allowlist (misalnya DOMPurify di server) sebelum render.

### Keamanan upload berkas
- [x] Validasi di server, bukan hanya atribut `accept` browser.
- [x] Tipe ditentukan dari magic bytes: PDF `%PDF-`, PNG 8 byte, JPEG `FF D8 FF`, WEBP `RIFF....WEBP`, DOCX (ZIP dengan `[Content_Types].xml` dan `word/document.xml`).
- [x] Ekstensi dan MIME kiriman harus cocok dengan tipe terdeteksi; ekstensi simpan diambil dari tipe terdeteksi.
- [x] Batas ukuran: PDF/DOCX 15 MB, gambar 2 MB, maksimal 20 PDF per unggahan, total PDF 50 MB; lampiran agenda maksimal 10 berkas dan total 50 MB per unggahan.
- [x] Nama simpan UUID + ekstensi whitelist; folder dibatasi `arsip`, `aset`, `hasil`, `agenda`; mode direktori `0700`, berkas `0600`.
- [x] `jalurAman` menolak path traversal, backslash, null byte, segmen ganda, dan ekstensi di luar whitelist.
- [x] Route `/api/berkas/...` memakai `Content-Disposition` tetap (`inline` untuk PDF/gambar, `attachment` untuk DOCX), `Cache-Control: private, no-store`, dan CSP sandbox untuk gambar.
- [x] Pratinjau PDF di agenda hanya mengizinkan iframe same-origin: `X-Frame-Options: SAMEORIGIN` dan `frame-ancestors 'self'` khusus `/api/berkas/...pdf`; halaman lain tetap `DENY`/`frame-ancestors 'none'`.
- [x] PDF dibatasi 100 halaman untuk ekstraksi teks; OCR dibatasi 5 halaman, 120 detik, output 2 MB.
- [x] Ekstraksi teks DOCX membaca arsip ZIP di memori tanpa menulis ke disk: hanya `word/document.xml` dan header/footer, metode 0/8, maksimal 2048 entri dan 10 MB per XML (mencegah zip bomb).
- [ ] Production: pindai berkas dengan antivirus (ClamAV/VirusTotal) dan simpan di object storage privat dengan URL bertanda tangan bila skala bertambah.
- [ ] Jangan pernah menyajikan folder `storage/` langsung dari Nginx.

### RCE / SSRF / CSRF / lain-lain
- [x] Child process OCR memakai `spawn` tanpa shell, argumen array, timeout, kill paksa, dan environment minimal (tanpa `DATABASE_URL`/secret).
- [x] `pdfjs-dist` diperbarui ke 6.5.438 yang menutup advisory eksekusi JavaScript PDF (GHSA-hq66-cqwq-w95j); `@napi-rs/canvas` disamakan ke 1.2.1.
- [x] Tidak ada `fetch` ke URL yang dikendalikan pengguna (tidak ada celah SSRF saat ini).
- [x] Server Action divalidasi origin-nya; `allowedOrigins` production hanya dari env `ALLOWED_ORIGINS` (wildcard hanya saat development).
- [x] Semua mutasi memakai POST/Server Action + cookie `SameSite=Lax`; tidak ada mutasi lewat GET.
- [x] Redirect `lanjut` hanya menerima path relatif internal (`tujuanRedirectAman`).
- [x] `next.config.mjs` mematikan `X-Powered-By`.
- [x] Seed tidak lagi memakai password bawaan; `ADMIN_PASSWORD` minimal 12 karakter wajib lewat env.

## 2. Konfigurasi production wajib

### `.env` production (contoh)
```env
NODE_ENV=production
DATABASE_URL="postgresql://sekpim_app:ISI_DI_SECRET_STORE@db.internal:5432/sekpim?sslmode=require"
ALLOWED_ORIGINS="https://sekpim.example.go.id"
TRUST_PROXY_HOPS="1"
# Hanya untuk seed awal, jangan disimpan di repo:
# ADMIN_USERNAME="admin"
# ADMIN_PASSWORD="isi-dari-secret-store-minimal-12-karakter"
```
Aturan:
- File `.env` tidak boleh ikut commit; gunakan secret store/manajer rahasia.
- `ALLOWED_ORIGINS` harus origin persis (skema + host + port bila ada), bukan wildcard.
- `TRUST_PROXY_HOPS` harus sama dengan jumlah reverse proxy tepercaya di depan aplikasi.
- Setelah update skema, jalankan `npx prisma db push` (atau migrasi Prisma yang setara) sebelum menyalakan versi baru karena ada kolom `Pengguna.peran` dan tabel `LampiranAgenda`.

### Nginx reverse proxy (contoh)
```nginx
limit_req_zone $binary_remote_addr zone=sekpim:10m rate=5r/s;

server {
    listen 443 ssl http2;
    server_name sekpim.example.go.id;

    ssl_certificate     /etc/letsencrypt/live/sekpim.example.go.id/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/sekpim.example.go.id/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_prefer_server_ciphers off;

    client_max_body_size 64m;
    server_tokens off;

    # Header keamanan juga dipasang middleware Next.js (CSP nonce).
    # Bila header yang sama dipasang di Nginx, gunakan nilai yang konsisten.
    add_header Strict-Transport-Security "max-age=63072000; includeSubDomains" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "DENY" always;
    add_header Referrer-Policy "same-origin" always;
    add_header Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=(), usb=()" always;

    location /_next/static/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    location / {
        limit_req zone=sekpim burst=20 nodelay;

        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_hide_header X-Powered-By;
    }

    # Jangan sajikan storage/ atau file tersembunyi.
    location ~ /\. { deny all; }
}
```
Catatan:
- Aplikasi harus berjalan di belakang HTTPS. Cookie sesi production memakai `Secure`.
- `X-Forwarded-For` harus ditulis Nginx (`$proxy_add_x_forwarded_for`); jangan percaya header itu bila aplikasi diakses langsung tanpa proxy.
- Batas laju Nginx adalah lapisan tambahan; aplikasi juga punya token bucket di middleware dan batas login di database.
- Untuk multi-instance/serverless, pindahkan rate limit token bucket ke penyimpanan bersama (Redis) atau andalkan Nginx/API gateway.

### CORS
- Aplikasi ini tidak memerlukan CORS lintas origin. Jangan menambahkan `Access-Control-Allow-Origin: *`.
- Bila nanti ada API publik, buat allowlist origin persis + verifikasi token, dan jangan izinkan kredensial dari origin wildcard.
- Saat ini Server Action hanya menerima origin yang sama atau `ALLOWED_ORIGINS`; wildcard `*.freebuff.site`/`*.agent37.app` hanya aktif saat development.

### Header keamanan di middleware
`middleware.ts` memasang:
- `Content-Security-Policy` dengan nonce per request di production
- `Strict-Transport-Security` (production)
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: same-origin`
- `Permissions-Policy` membatasi kamera, mikrofon, lokasi, pembayaran, USB
- `Cross-Origin-Opener-Policy: same-origin`
- `Cross-Origin-Resource-Policy: same-origin`
- `Cache-Control: private, no-store` untuk berkas sensitif dan API surat

### Rate limiting
- Middleware: token bucket 240 permintaan, isi ulang 4/detik per IP.
- Login: maksimal 8 kegagalan/15 menit per IP dan 20 kegagalan/15 menit per username.
- Nginx: `limit_req` 5 permintaan/detik per IP dengan burst 20.
- Produksi skala besar: gunakan Redis/WAF terkelola untuk rate limit terdistribusi.

## 3. Hasil audit kode dan perbaikan

| # | Risiko | Temuan | Perbaikan |
|---|--------|--------|-----------|
| 1 | **Critical** | Semua Server Action di `lib/actions.ts` dapat dipanggil tanpa sesi valid (hanya layout halaman yang memeriksa login). | Setiap aksi mutasi memanggil `wajibAksi()` yang memeriksa origin, sesi database, dan peran. |
| 2 | **High** | Login brute force dapat dilewati dengan memalsukan `X-Forwarded-For` karena mengambil nilai paling kiri; pembatasan hanya per IP. | `ambilIpKlien()` membaca dari kanan sesuai `TRUST_PROXY_HOPS`, validasi format IP, batas per IP + per username, dan scrypt palsu untuk username tak dikenal. |
| 3 | **High** | Validasi upload memakai logika OR antara MIME dan ekstensi, lalu ekstensi diambil dari nama file pengguna. | Deteksi magic bytes, MIME dan ekstensi wajib cocok, ekstensi simpan kanonis, batas jumlah/total, validasi path, mode berkas ketat, header unduhan aman. |
| 4 | **High** | Tidak ada RBAC; semua sesi bisa menjalankan aksi admin dan aksi operasional. | Kolom `peran` (`ADMIN`/`OPERATOR`), guard per aksi, guard halaman admin, menu admin disembunyikan, dan route API memeriksa sesi. |
| 5 | **Medium** | `allowedOrigins` Server Action memakai wildcard domain hosting bersama di semua lingkungan; rawan CSRF/asal tidak tepercaya. | Production hanya memakai `ALLOWED_ORIGINS` persis; wildcard hanya untuk development. Ditambah pemeriksaan `Origin`/`Sec-Fetch-Site` di server. |
| 6 | **Medium** | Header keamanan belum memiliki CSP, HSTS, COOP/CORP; `X-Frame-Options` masih `SAMEORIGIN`. | CSP nonce di middleware, HSTS production, `X-Frame-Options: DENY`, COOP/CORP, dan `X-Powered-By` dimatikan. |
| 7 | **Medium** | `lanjut` pada login hanya dicek `startsWith("/")` dan `!startsWith("//")`; masih bisa menjadi open redirect dengan variasi backslash/encoding. | `tujuanRedirectAman()` memvalidasi URL relatif internal, menolak backslash, kontrol, dan origin luar. |
| 8 | **Medium** | `decodeURIComponent(params.galat)` dapat melempar `URIError` (500) dan melakukan decode ganda. | Semua halaman menampilkan query yang sudah didekode Next.js dengan batas panjang `slice(0, 300)`. |
| 9 | **Medium** | ID dari URL memakai `Number()`/`Number.isFinite`; nilai `NaN`/desimal bisa memicu error Prisma. Input teks form tidak dibatasi panjangnya. | Helper `idPositif()` dipakai di halaman dan route API; batas panjang dan whitelist status/kode/format ditambahkan di server. |
| 10 | **Medium** | `JSON.parse` format tidak dibungkus try/catch di `terbitkanSurat`; payload variabel tidak dibatasi. | Parsing memakai `bacaFormatJson()` yang aman; `bacaVariabel()` membatasi jumlah key, pola nama, dan panjang nilai. |
| 11 | **Medium** | Child process OCR mewarisi seluruh `process.env` (termasuk `DATABASE_URL`) dan output tidak dibatasi. | Environment minimal, `spawn` tanpa shell, timeout, kill paksa, batas output 2 MB, batas halaman PDF/OCR. |
| 11a | **High** | `pdfjs-dist` 5.x rentan eksekusi JavaScript saat membuka PDF berbahaya (GHSA-hq66-cqwq-w95j). | `pdfjs-dist` diperbarui ke 6.5.438; `@napi-rs/canvas` ke 1.2.1; `sharp` ke 0.35.6; `postcss` di-override ke 8.5.35. |
| 12 | **Medium** | Halaman login me-redirect balik ke `/` hanya berdasarkan keberadaan cookie; cookie palsu/kedaluwarsa menyebabkan loop redirect. | Redirect login memeriksa sesi valid ke database; middleware tidak lagi redirect `/login` hanya karena ada cookie. |
| 13 | **Medium** | Seed memiliki password admin default yang tertulis di kode. | `ADMIN_PASSWORD` wajib dari env dan minimal 12 karakter; seed gagal bila tidak memenuhi. |
| 14 | **Low** | Route berkas mengembalikan `application/octet-stream` untuk ekstensi tak dikenal dan path tidak dibatasi jumlah segmen. | Hanya ekstensi gambar/PDF whitelist yang dilayani; path wajib dua segmen; 404 untuk sisanya; cache sensitif `no-store`. |
| 15 | **Low** | Path `storage` dan penulisan berkas belum membatasi mode izin. | Validasi folder/ekstensi/nama, `flag: "wx"`, mode direktori `0700` dan berkas `0600`. |

### Celah yang tidak ditemukan
- **SQL Injection:** query Prisma selalu berparameter; raw query penomoran memakai tagged template dengan binding parameter.
- **XSS:** tidak ada `dangerouslySetInnerHTML`; React meng-escape teks; HTML internal memakai `escapeHtml`; CSP membatasi eksekusi script.
- **SSRF:** tidak ada request jaringan ke URL yang dikendalikan pengguna.
- **RCE langsung:** tidak ada `eval`, eksekusi shell, atau perintah sistem dari input pengguna. OCR memakai `spawn` dengan argumen array, timeout, dan environment minimal.

### Sisa temuan dependency (dev/CLI)
`npm audit --omit=dev` setelah perbaikan masih melaporkan 4 temuan `high` pada rantai CLI Prisma 6 (`@prisma/config` → `deepmerge-ts` dan `effect`). Paket `prisma` hanya dipakai untuk `prisma generate`/`db push`/`db seed`, bukan dijalankan di runtime aplikasi. Perbaikan memerlukan upgrade mayor ke Prisma 7; jadwalkan upgrade terpisah dan uji ulang skema/seed. Jangan menjalankan perintah Prisma CLI terhadap input tidak tepercaya.

## 4. Langkah setelah deploy

1. Jalankan migrasi skema (`npx prisma db push` atau migrasi Prisma) untuk kolom `Pengguna.peran`.
2. Pastikan `.env` production berisi `DATABASE_URL`, `ALLOWED_ORIGINS`, `TRUST_PROXY_HOPS`, dan tidak memuat password default.
3. Aktifkan HTTPS + HSTS di reverse proxy.
4. Ganti password akun admin awal dengan kata sandi kuat dari secret store.
5. Batasi izin akun database dan user proses aplikasi (least privilege).
6. Uji ulang login, unggah PDF/gambar, terbit surat, PDF/DOCX, dan pratinjau setelah deploy.
