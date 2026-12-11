Berikut adalah Blueprint Modul Lengkap Sistem Surat Generator & Arsip Dinamis dengan tech stack Node.js yang merangkum seluruh alur diskusi kita—mulai dari inisiasi PDF lama sekali unggah, klasifikasi otomatis per jenis surat, penomoran & penanggalan otomatis, penyesuaian kop/TTD, hingga mekanisme rolling base (arsip terbaru otomatis menjadi acuan surat berikutnya).


Rincian 7 Modul Utama


Modul 1: Inisiasi Arsip & Auto-Classifier (Sekali Upload)

• Fungsi: Memproses kumpulan PDF surat lama (surat masuk maupun keluar) saat pertama kali sistem digunakan, atau saat ada surat masuk fisik baru yang di-scan.
• Alur Kerja:
	1. Pengguna mengunggah banyak file PDF sekaligus (bulk upload).
	2. Sistem mengekstrak teks menggunakan PDF Parser (dan OCR jika PDF berupa hasil scan gambar).
	3.Classifier otomatis mendeteksi:
		• Arah Surat: SURAT_MASUK atau SURAT_KELUAR.
		• Jenis Surat: Misal PEMBERITAHUAN, PERMOHONAN_BANTUAN, IZIN_GEDUNG, atau otomatis membuat kategori baru jika belum terdaftar.
		• Metadata Penting: Nomor surat terakhir (untuk sinkronisasi counter), tanggal surat, pengirim/tujuan, dan perihal.
	4. Output: Data masuk ke tabel arsip sesuai arahnya, dan pola teks surat keluar disimpan sebagai Base Dasar Awal di Modul 2.

Modul 2: Master Jenis Surat & Rolling Base (Memori Acuan Hidup)

• Fungsi: Menyimpan konfigurasi baku dan "ingatan" struktur kalimat terbaru untuk masing-masing jenis surat agar tidak perlu mengunggah ulang PDF.
• Alur Kerja:
	1. Setiap jenis surat (Pemberitahuan, Permohonan Bantuan, Izin Gedung, dll.) memiliki satu baris konfigurasi utama.
	2. Menyimpan kolom latest_base_content (teks/struktur dari surat terakhir yang diterbitkan pada kategori tersebut).
	3. Mekanisme Berantai (Rolling): Setiap kali surat baru diterbitkan dari Modul 7, kolom latest_base_content otomatis diperbarui dengan struktur surat yang baru saja terbit.

Modul 3: Drafting & Variable Replacer Engine

• Fungsi: Menyusun isi surat baru berdasarkan base terakhir di kategori yang sama, sehingga gaya bahasa, salam pembuka/penutup, dan tata letak paragraf tetap konsisten.
• Alur Kerja:
	1. Pengguna memilih Jenis Surat (tanpa upload file) dan mengisi form poin perubahan (misal: Tujuan, Perihal, Tanggal Kegiatan, Lokasi, Rincian Kebutuhan).
	2. (Opsional - Jika Membalas Surat Masuk): Pengguna memilih salah satu data dari Arsip Surat Masuk (misal: surat permohonan Izin Gedung), maka otomatis menarik nomor surat masuk, tanggal, dan nama pemohon sebagai referensi balasan.
	3. memadukan latest_base_content dengan input baru pengguna, menghasilkan draf badan surat yang siap pakai.

Modul 4: Penomoran & Penanggalan Otomatis

• Fungsi: Menjamin nomor surat berurutan secara akurat tanpa bentrok, menyesuaikan kode kategori dan periode bulan/tahun.
• Alur Kerja:
	1. Membaca last_number pada tabel urutan berdasarkan Kode Jenis Surat dan Tahun Berjalan (misal: 014 untuk kode PB).
	2. Melakukan database lock saat pembuatan surat agar dua admin yang membuat surat bersamaan tidak mendapat nomor kembar.
	3. Menggabungkan variabel menjadi format baku (contoh: 015/PB-INSTANSI/XII/2026).
	4. Mengisi tanggal surat secara otomatis mengikuti tanggal sistem saat diterbitkan (format baku Indonesia, misal: 11 Desember 2026).

Modul 5: Manajemen Kop Surat & TTD Otomatis

• Fungsi: Menempelkan identitas visual instansi dan blok tanda tangan pejabat secara otomatis sesuai jenis surat yang dipilih.
• Alur Kerja:
	1. Master Profil Kop: Menyimpan beberapa variasi kop surat (misal: Kop Utama Yayasan, Kop Unit Sekolah, Kop Panitia Kegiatan) dalam format gambar resolusi tinggi atau HTML/CSS.
	2. Master Pejabat & TTD: Menyimpan data nama pejabat, jabatan, NIP/NIY, serta file PNG transparan tanda tangan dan stempel (atau QR Code verifikasi).
	3. Pemetaan Otomatis (Auto-Mapping): Saat jenis surat dipilih (misal: Permohonan Bantuan), sistem otomatis memasang Kop Utama dan TTD Pimpinan Tertinggi; sedangkan jika memilih Pemberitahuan Internal, sistem otomatis memasang TTD Kepala Bagian/Sekretaris. Pengguna tetap bisa mengubahnya manual via dropdown jika dibutuhkan.

Modul 6: Live Preview & Document Builder (HTML/DOCX to PDF)

• Fungsi: Merakit seluruh elemen (Kop + Nomor/Tanggal + Badan Surat + Blok TTD) menjadi dokumen resmi siap cetak.
• Alur Kerja:
	1. Menampilkan halaman Live Preview (WYSIWYG) sehingga pengguna bisa mengedit sedikit kata jika diperlukan sebelum dicetak.
	2. Merender tampilan ke file PDF standar A4/F4 dengan margin presisi (menggunakan Puppeteer/DomPDF) dan opsi unduh versi DOCX jika butuh suntingan lanjutan di Word.

Modul 7: Buku Agenda & Arsip Terpadu (Surat Masuk & Keluar)

• Fungsi: Pusat penyimpanan riwayat persuratan sekaligus sumber referensi otomatis bagi surat-surat berikutnya.
• Sub-Modul Arsip Surat Keluar:
	• Mencatat otomatis: Nomor Surat, Tanggal Terbit, Jenis Surat, Tujuan, Perihal, Pejabat TTD, dan File PDF Final.
	• Menyediakan tombol "Gunakan Sebagai Acuan Lagi" jika pengguna ingin membuat surat serupa dari arsip spesifik tertentu (selain acuan otomatis terbaru).
• Sub-Modul Arsip Surat Masuk:
	• Mencatat: Nomor Surat Asal, Tanggal Surat Asal, Kategori (misal: Izin Gedung), Pengirim, Ringkasan Isi, File PDF Scan, dan Status (Belum Dibalas / Sudah Dibalas).
	• Menyediakan tombol aksi cepat "Buat Surat Balasan" yang langsung mengarahkan data surat masuk ini ke Modul 3.


Ringkasan Struktur Tabel Database Utama


Nama Tabel	Relasi & Kolom Kunci	Peran dalam Sistem
master_jenis_surat	id, nama_jenis, kode_surat, default_kop_id, default_ttd_id, latest_base_text	Otak kategori surat, aturan kop/TTD bawaan, dan penyimpanan pola teks terbaru.
master_kop	id, nama_unit, header_html_atau_gambar	Menyimpan variasi Kop Surat resmi.
master_ttd	id, nama_pejabat, jabatan, nomor_induk, ttd_stempel_png	Menyimpan data penandatangan dan aset gambar TTD/stempel.
nomor_sequences	id, jenis_surat_id, tahun, bulan, last_number	Mengunci dan menghitung nomor urut otomatis agar tidak ganda.
arsip_surat_keluar	id, jenis_surat_id, nomor_lengkap, tanggal, tujuan, perihal, isi_html, pdf_path	Riwayat surat keluar resmi & pembaru latest_base_text.
arsip_surat_masuk	id, jenis_surat_id, nomor_asal, tanggal_asal, pengirim, perihal, ringkasan_ai, pdf_path, balasan_surat_keluar_id	Riwayat surat masuk & sumber konteks otomatis untuk surat balasan.

