import { PrismaClient } from "@prisma/client";
import { randomBytes, scryptSync } from "node:crypto";

const db = new PrismaClient();

const ADMIN_USERNAME = (process.env.ADMIN_USERNAME ?? "admin").toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
if (!ADMIN_PASSWORD || ADMIN_PASSWORD.length < 12) {
  throw new Error("ADMIN_PASSWORD wajib diisi minimal 12 karakter sebelum menjalankan seed.");
}

/** Hash scrypt, format sama dengan lib/auth.ts. */
function hashPassword(password) {
  const garam = randomBytes(16).toString("hex");
  const kunci = scryptSync(password, garam, 64);
  return `scrypt$${garam}$${kunci.toString("hex")}`;
}
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
const BULAN = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const sekarang = new Date();

function tanggalBulanLalu(offset, hari) {
  const dasar = new Date(sekarang.getFullYear(), sekarang.getMonth() - offset, 1);
  const batas = offset === 0 ? Math.min(hari, sekarang.getDate()) : hari;
  return new Date(dasar.getFullYear(), dasar.getMonth(), batas);
}

function isi(template, nilai) {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_all, key) => nilai[key] ?? "_");
}

const template = {
  pemberitahuan: `Dengan hormat,

Dalam rangka {{nama_kegiatan}} yang akan dilaksanakan pada {{tanggal_kegiatan}} di {{lokasi}}, kami menyampaikan pemberitahuan sebagai berikut.

{{rincian}}

Sehubungan dengan hal tersebut, kami mohon perhatian dan dukungan Bapak/Ibu untuk kelancaran kegiatan tersebut.

Demikian pemberitahuan ini kami sampaikan. Atas perhatian dan kerja sama Bapak/Ibu, kami ucapkan terima kasih.

Hormat kami,`,
  permohonan: `Dengan hormat,

Sehubungan dengan rencana penyelenggaraan {{nama_kegiatan}} pada {{tanggal_kegiatan}} di {{lokasi}}, kami mengajukan permohonan bantuan {{jenis_bantuan}}.

Adapun rincian kebutuhan yang kami ajukan adalah sebagai berikut:

{{rincian}}

Besar harapan kami atas perhatian dan bantuan yang diberikan. Kami sampaikan terima kasih.

Hormat kami,`,
  izin: `Dengan hormat,

Menindaklanjuti {{referensi}}, kami mengajukan permohonan izin penggunaan {{lokasi}} untuk kegiatan {{nama_kegiatan}} pada {{tanggal_kegiatan}} pukul {{waktu}}.

Kegiatan ini akan diikuti oleh {{peserta}}. Kami akan bertanggung jawab atas kebersihan dan ketertiban tempat setelah kegiatan selesai.

Demikian permohonan ini kami sampaikan. Atas perhatian Bapak/Ibu, kami ucapkan terima kasih.

Hormat kami,`,
  undangan: `Dengan hormat,

Dalam rangka {{nama_kegiatan}}, kami mengundang Bapak/Ibu untuk hadir pada:

Hari, tanggal: {{tanggal_kegiatan}}
Waktu: {{waktu}}
Tempat: {{lokasi}}
Acara: {{nama_kegiatan}}

Kehadiran Bapak/Ibu sangat kami harapkan untuk kelancaran acara tersebut.

Demikian undangan ini kami sampaikan. Atas perhatian Bapak/Ibu, kami ucapkan terima kasih.

Hormat kami,`,
  tugas: `Dengan hormat,

Dalam rangka {{nama_kegiatan}} yang dilaksanakan pada {{tanggal_kegiatan}} di {{lokasi}}, kami menugaskan:

Nama: {{nama_petugas}}
Jabatan: {{jabatan_petugas}}

Yang bersangkutan bertanggung jawab melaksanakan tugas sesuai ketentuan dan melaporkan hasilnya kepada pimpinan.

Demikian surat tugas ini diterbitkan untuk dilaksanakan dengan penuh tanggung jawab.

Hormat kami,`,
};

async function main() {
  await db.loginAttempt.deleteMany();
  await db.sesi.deleteMany();
  await db.pengguna.deleteMany();
  await db.pengaturan.deleteMany();
  await db.arsipSuratMasuk.deleteMany();
  await db.arsipSuratKeluar.deleteMany();
  await db.nomorSequence.deleteMany();
  await db.masterJenisSurat.deleteMany();
  await db.masterTtd.deleteMany();
  await db.masterKop.deleteMany();

  const kopYayasan = await db.masterKop.create({
    data: {
      namaUnit: "Kop Yayasan",
      instansi: "YAYASAN PENDIDIKAN ISLAM AL-HIKMAH",
      subInstansi: "SEKRETARIAT PIMPINAN",
      alamat: "Jl. Kaliurang Km. 8, Kalasan, Sleman, D.I. Yogyakarta 55571",
      kontak: "Telp. (0274) 4459120  |  sekretariat@alhikmah.sch.id",
      isActive: true,
      isDefault: true,
    },
  });

  const kopSekolah = await db.masterKop.create({
    data: {
      namaUnit: "Kop SMP Al-Hikmah",
      instansi: "SMP ISLAM AL-HIKMAH",
      subInstansi: "KALASAN, SLEMAN",
      alamat: "Jl. Kaliurang Km. 8, Kalasan, Sleman, D.I. Yogyakarta",
      kontak: "Telp. (0274) 4459121  |  smp@alhikmah.sch.id",
      isActive: true,
    },
  });

  await db.masterKop.create({
    data: {
      namaUnit: "Kop Panitia",
      instansi: "PANITIA MILAD AL-HIKMAH KE-25",
      subInstansi: "SEKRETARIAT PANITIA",
      alamat: "Gedung Serbaguna Al-Hikmah, Kalasan, Sleman",
      kontak: "panitia@alhikmah.sch.id",
      isActive: false,
    },
  });

  const ketua = await db.masterTtd.create({
    data: {
      namaPejabat: "KH. Ahmad Fauzan, S.Pd.I., M.Pd.",
      jabatan: "Ketua Yayasan",
      nomorInduk: "NIY 1978 0412",
    },
  });

  const kepala = await db.masterTtd.create({
    data: {
      namaPejabat: "Muhammad Ridwan, S.Pd.",
      jabatan: "Kepala Sekolah",
      nomorInduk: "NIP 19850311 201001 1 004",
    },
  });

  const sekretaris = await db.masterTtd.create({
    data: {
      namaPejabat: "Siti Aisyah, S.E.",
      jabatan: "Sekretaris Yayasan",
      nomorInduk: "NIY 2011 0927",
    },
  });

  const jenisData = [
    {
      namaJenis: "Pemberitahuan",
      kodeSurat: "PB",
      defaultKopId: kopYayasan.id,
      defaultTtdId: ketua.id,
      latestBaseText: template.pemberitahuan,
    },
    {
      namaJenis: "Permohonan Bantuan",
      kodeSurat: "PBT",
      defaultKopId: kopYayasan.id,
      defaultTtdId: ketua.id,
      latestBaseText: template.permohonan,
    },
    {
      namaJenis: "Izin Gedung",
      kodeSurat: "IZ",
      defaultKopId: kopSekolah.id,
      defaultTtdId: kepala.id,
      latestBaseText: template.izin,
    },
    {
      namaJenis: "Undangan",
      kodeSurat: "UD",
      defaultKopId: kopYayasan.id,
      defaultTtdId: sekretaris.id,
      latestBaseText: template.undangan,
    },
    {
      namaJenis: "Surat Tugas",
      kodeSurat: "ST",
      defaultKopId: kopYayasan.id,
      defaultTtdId: ketua.id,
      latestBaseText: template.tugas,
    },
  ];

  const jenis = {};
  for (const data of jenisData) {
    jenis[data.kodeSurat] = await db.masterJenisSurat.create({ data });
  }

  const contoh = [
    {
      kode: "PB",
      offset: 5,
      hari: 9,
      urut: 1,
      tujuan: "Seluruh wali santri\nSMP Islam Al-Hikmah",
      perihal: "Pemberitahuan Libur Semester Genap",
      kertas: "A4",
      nilai: {
        nama_kegiatan: "libur akhir semester genap",
        tanggal_kegiatan: "29 Juni 2026",
        lokasi: "SMP Islam Al-Hikmah",
        rincian:
          "Libur berlangsung dari 29 Juni sampai 11 Juli 2026. Kegiatan belajar mengajar dimulai kembali pada Senin, 13 Juli 2026.",
      },
    },
    {
      kode: "UD",
      offset: 5,
      hari: 18,
      urut: 1,
      tujuan: "Bapak/Ibu Guru dan Karyawan\nSMP Islam Al-Hikmah",
      perihal: "Undangan Rapat Evaluasi Semester Genap",
      nilai: {
        nama_kegiatan: "Rapat evaluasi semester genap",
        tanggal_kegiatan: "Kamis, 25 Juni 2026",
        waktu: "08.00 - 11.00 WIB",
        lokasi: "Ruang Guru SMP Islam Al-Hikmah",
      },
    },
    {
      kode: "PB",
      offset: 4,
      hari: 6,
      urut: 1,
      tujuan: "Seluruh orang tua santri\nTPQ Nurul Huda",
      perihal: "Pemberitahuan Jadwal Munaqosyah",
      nilai: {
        nama_kegiatan: "Munaqosyah tahfizh",
        tanggal_kegiatan: "18 Agustus 2026",
        lokasi: "Aula Al-Hikmah",
        rincian:
          "Setiap santri wajib menyetorkan hafalan minimal dua juz. Jadwal per kelas ditempel pada papan pengumuman TPQ.",
      },
    },
    {
      kode: "PBT",
      offset: 4,
      hari: 12,
      urut: 1,
      tujuan: "Ketua Baznas Kabupaten Sleman\nYogyakarta",
      perihal: "Permohonan Bantuan Beasiswa Santri",
      nilai: {
        nama_kegiatan: "program beasiswa santri yatim",
        tanggal_kegiatan: "September 2026 - Juni 2027",
        lokasi: "Yayasan Pendidikan Islam Al-Hikmah",
        jenis_bantuan: "beasiswa pendidikan untuk 24 santri",
        rincian:
          "1. Biaya SPP untuk 18 santri selama satu tahun ajaran.\n2. Paket buku pelajaran untuk 24 santri.\n3. Biaya seragam bagi 6 santri baru.",
      },
    },
    {
      kode: "IZ",
      offset: 4,
      hari: 20,
      urut: 1,
      tujuan: "Kepala SMP Islam Al-Hikmah\nSleman",
      perihal: "Permohonan Izin Penggunaan Aula",
      nilai: {
        referensi: "surat Nomor 031/TPQ/VIII/2026 tanggal 12 Agustus 2026 dari TPQ Nurul Huda perihal permohonan izin aula",
        lokasi: "Aula Al-Hikmah",
        nama_kegiatan: "Munaqosyah tahfizh TPQ Nurul Huda",
        tanggal_kegiatan: "18 Agustus 2026",
        waktu: "07.30 - 12.00 WIB",
        peserta: "82 santri dan 12 pendamping",
      },
    },
    {
      kode: "PB",
      offset: 3,
      hari: 3,
      urut: 1,
      tujuan: "Seluruh wali santri\nSMP Islam Al-Hikmah",
      perihal: "Pemberitahuan Jadwal Asesmen Tengah Semester",
      nilai: {
        nama_kegiatan: "asesmen tengah semester ganjil",
        tanggal_kegiatan: "5 - 10 Oktober 2026",
        lokasi: "SMP Islam Al-Hikmah",
        rincian:
          "Asesmen dilaksanakan setiap hari pukul 07.30 - 12.00 WIB. Santri wajib membawa kartu peserta dan hadir paling lambat 15 menit sebelum ujian.",
      },
    },
    {
      kode: "UD",
      offset: 3,
      hari: 9,
      urut: 1,
      tujuan: "Pengurus Komite Sekolah\nSMP Islam Al-Hikmah",
      perihal: "Undangan Rapat Koordinasi Komite Sekolah",
      nilai: {
        nama_kegiatan: "Rapat koordinasi program semester ganjil",
        tanggal_kegiatan: "Selasa, 15 September 2026",
        waktu: "13.00 WIB",
        lokasi: "Ruang Rapat Yayasan",
      },
    },
    {
      kode: "PB",
      offset: 3,
      hari: 16,
      urut: 2,
      tujuan: "Seluruh wali santri\nSMP Islam Al-Hikmah",
      perihal: "Pemberitahuan Kegiatan Studi Lapangan",
      nilai: {
        nama_kegiatan: "studi lapangan kelas VIII",
        tanggal_kegiatan: "1 Oktober 2026",
        lokasi: "Museum Sonobudoyo dan Benteng Vredeburg",
        rincian:
          "Peserta berkumpul di sekolah pukul 06.30 WIB. Biaya kegiatan sebesar Rp185.000 per santri sudah termasuk transportasi dan tiket masuk.",
      },
    },
    {
      kode: "ST",
      offset: 3,
      hari: 22,
      urut: 1,
      tujuan: "Ust. Fajar Nugroho, S.Pd.\nSMP Islam Al-Hikmah",
      perihal: "Surat Tugas Pendampingan Studi Lapangan",
      nilai: {
        nama_kegiatan: "studi lapangan kelas VIII",
        tanggal_kegiatan: "1 Oktober 2026",
        lokasi: "Museum Sonobudoyo dan Benteng Vredeburg",
        nama_petugas: "Ust. Fajar Nugroho, S.Pd.",
        jabatan_petugas: "Wali Kelas VIII B",
      },
    },
    {
      kode: "IZ",
      offset: 2,
      hari: 5,
      urut: 1,
      tujuan: "Kepala SMP Islam Al-Hikmah\nSleman",
      perihal: "Permohonan Izin Penggunaan Lapangan",
      nilai: {
        referensi: "surat Nomor 044/KOM/X/2026 tanggal 2 Oktober 2026 dari Komite Sekolah perihal usulan pekan olahraga",
        lokasi: "lapangan sekolah",
        nama_kegiatan: "Pekan Olahraga Santri",
        tanggal_kegiatan: "19 - 22 Oktober 2026",
        waktu: "07.00 - 11.00 WIB",
        peserta: "seluruh santri kelas VII dan VIII",
      },
    },
    {
      kode: "PBT",
      offset: 2,
      hari: 11,
      urut: 2,
      tujuan: "Ketua Panitia Milad Al-Hikmah\nSleman",
      perihal: "Permohonan Bantuan Konsumsi Milad ke-25",
      nilai: {
        nama_kegiatan: "Milad Al-Hikmah ke-25",
        tanggal_kegiatan: "22 November 2026",
        lokasi: "Gedung Serbaguna Al-Hikmah",
        jenis_bantuan: "konsumsi untuk 400 peserta",
        rincian:
          "1. 400 kotak makan untuk peserta dan tamu undangan.\n2. 60 kotak snack untuk panitia.\n3. Air mineral 20 dus.",
      },
    },
    {
      kode: "UD",
      offset: 2,
      hari: 18,
      urut: 2,
      tujuan: "Alumni Al-Hikmah angkatan 2015-2024",
      perihal: "Undangan Reuni Akbar dan Milad ke-25",
      nilai: {
        nama_kegiatan: "Reuni akbar dan Milad Al-Hikmah ke-25",
        tanggal_kegiatan: "Sabtu, 22 November 2026",
        waktu: "07.30 WIB - selesai",
        lokasi: "Gedung Serbaguna Al-Hikmah",
      },
    },
    {
      kode: "PB",
      offset: 1,
      hari: 4,
      urut: 1,
      tujuan: "Seluruh wali santri\nSMP Islam Al-Hikmah",
      perihal: "Pemberitahuan Pembagian Rapor Semester Ganjil",
      nilai: {
        nama_kegiatan: "pembagian rapor semester ganjil",
        tanggal_kegiatan: "19 Desember 2026",
        lokasi: "Ruang kelas masing-masing",
        rincian:
          "Pembagian rapor dimulai pukul 07.30 WIB. Wali santri wajib hadir untuk menerima rapor sekaligus berkonsultasi dengan wali kelas.",
      },
    },
    {
      kode: "IZ",
      offset: 1,
      hari: 12,
      urut: 2,
      tujuan: "Kepala SMP Islam Al-Hikmah\nSleman",
      perihal: "Permohonan Izin Penggunaan Aula untuk Wisuda Tahfizh",
      nilai: {
        referensi: "surat Nomor 051/TPQ/XI/2026 tanggal 6 November 2026 dari TPQ Nurul Huda perihal permohonan izin aula",
        lokasi: "Aula Al-Hikmah",
        nama_kegiatan: "Wisuda tahfizh angkatan ke-9",
        tanggal_kegiatan: "13 Desember 2026",
        waktu: "08.00 - 12.00 WIB",
        peserta: "96 santri dan 150 wali santri",
      },
    },
    {
      kode: "PB",
      offset: 0,
      hari: 2,
      urut: 1,
      tujuan: "Seluruh orang tua santri\nTPQ Nurul Huda",
      perihal: "Pemberitahuan Libur Awal Semester Genap",
      nilai: {
        nama_kegiatan: "libur awal semester genap",
        tanggal_kegiatan: "22 - 31 Desember 2026",
        lokasi: "TPQ Nurul Huda",
        rincian:
          "Kegiatan belajar mengajar dimulai kembali pada 5 Januari 2027. Pendaftaran santri baru dibuka mulai 2 Januari 2027.",
      },
    },
    {
      kode: "PBT",
      offset: 0,
      hari: 5,
      urut: 1,
      tujuan: "Ketua Takmir Masjid Al-Hikmah\nSleman",
      perihal: "Permohonan Bantuan Renovasi Tempat Wudu",
      nilai: {
        nama_kegiatan: "renovasi tempat wudu masjid",
        tanggal_kegiatan: "Januari 2027",
        lokasi: "Masjid Al-Hikmah",
        jenis_bantuan: "bahan bangunan dan tenaga kerja",
        rincian:
          "1. Keramik lantai 48 m2.\n2. Empat kran dan dua bak air.\n3. Biaya tukang selama 12 hari kerja.",
      },
    },
    {
      kode: "UD",
      offset: 0,
      hari: 8,
      urut: 1,
      tujuan: "Pengurus Yayasan dan Kepala Unit\nAl-Hikmah",
      perihal: "Undangan Rapat Kerja Awal Tahun",
      nilai: {
        nama_kegiatan: "Rapat kerja awal tahun 2027",
        tanggal_kegiatan: "Kamis, 17 Desember 2026",
        waktu: "08.30 WIB",
        lokasi: "Ruang Rapat Yayasan",
      },
    },
    {
      kode: "ST",
      offset: 0,
      hari: 10,
      urut: 1,
      tujuan: "Ust. Fajar Nugroho, S.Pd.\nSMP Islam Al-Hikmah",
      perihal: "Surat Tugas Pendampingan Wisuda Tahfizh",
      nilai: {
        nama_kegiatan: "Wisuda tahfizh angkatan ke-9",
        tanggal_kegiatan: "13 Desember 2026",
        lokasi: "Aula Al-Hikmah",
        nama_petugas: "Ust. Fajar Nugroho, S.Pd.",
        jabatan_petugas: "Koordinator Tahfizh",
      },
    },
  ];

  const hitungan = new Map();
  const suratTersimpan = [];

  for (const item of contoh) {
    const jenisSurat = jenis[item.kode];
    const tanggal = tanggalBulanLalu(item.offset, item.hari);
    const kunci = `${item.kode}-${tanggal.getFullYear()}-${tanggal.getMonth()}`;
    const urut = hitungan.get(kunci) ?? item.urut;
    hitungan.set(kunci, urut + 1);

    const nomor = `${String(urut).padStart(3, "0")}/${item.kode}-YPI/${ROMAN[tanggal.getMonth()]}/${tanggal.getFullYear()}`;
    const isiSurat = isi(
      item.kode === "PB"
        ? template.pemberitahuan
        : item.kode === "PBT"
          ? template.permohonan
          : item.kode === "IZ"
            ? template.izin
            : item.kode === "UD"
              ? template.undangan
              : template.tugas,
      item.nilai,
    );

    const surat = await db.arsipSuratKeluar.create({
      data: {
        jenisSuratId: jenisSurat.id,
        nomorLengkap: nomor,
        tanggal,
        tujuan: item.tujuan,
        perihal: item.perihal,
        isiPlain: isiSurat,
        isiHtml: isiSurat
          .split(/\n\s*\n/)
          .map((p) => `<p>${p.replace(/\n/g, "<br />")}</p>`)
          .join(""),
        variabelJson: JSON.stringify(item.nilai),
        kopId: jenisSurat.defaultKopId,
        ttdId: jenisSurat.defaultTtdId,
        status: "TERBIT",
      },
    });
    suratTersimpan.push({ ...surat, kode: item.kode });
  }

  // Sinkronkan counter nomor dengan nomor terbesar pada arsip.
  const sequences = new Map();
  for (const surat of suratTersimpan) {
    const angka = Number(surat.nomorLengkap.split("/")[0]);
    const kunci = `${surat.jenisSuratId}-${surat.tanggal.getFullYear()}-${surat.tanggal.getMonth()}`;
    const lama = sequences.get(kunci);
    if (!lama || angka > lama.urut) {
      sequences.set(kunci, {
        jenisSuratId: surat.jenisSuratId,
        tahun: surat.tanggal.getFullYear(),
        bulan: surat.tanggal.getMonth(),
        urut: angka,
      });
    }
  }
  for (const nilai of sequences.values()) {
    await db.nomorSequence.create({
      data: {
        jenisSuratId: nilai.jenisSuratId,
        tahun: nilai.tahun,
        bulan: nilai.bulan,
        lastNumber: nilai.urut,
      },
    });
  }

  const undanganMilad = suratTersimpan.find(
    (s) => s.kode === "UD" && s.perihal.includes("Reuni"),
  );

  const suratMasuk = [
    {
      jenis: "IZ",
      nomorAsal: "042/GD-ALH/XI/2026",
      offset: 1,
      hari: 24,
      pengirim: "TPQ Nurul Huda",
      perihal: "Permohonan Izin Penggunaan Aula Al-Hikmah",
      ringkasan:
        "TPQ Nurul Huda memohon izin memakai Aula Al-Hikmah untuk Wisuda Tahfizh angkatan ke-9 pada 13 Desember 2026 pukul 08.00 - 12.00 WIB.",
      status: "BELUM_DIBALAS",
      confidence: 0.86,
    },
    {
      jenis: "PBT",
      nomorAsal: "018/PAN/XI/2026",
      offset: 1,
      hari: 19,
      pengirim: "Panitia Milad Al-Hikmah ke-25",
      perihal: "Permohonan Bantuan Konsumsi Milad ke-25",
      ringkasan:
        "Panitia memohon bantuan konsumsi untuk 400 peserta dan 60 panitia pada acara Milad Al-Hikmah ke-25 tanggal 22 November 2026.",
      status: "BELUM_DIBALAS",
      confidence: 0.82,
    },
    {
      jenis: "UD",
      nomorAsal: "112/DS-SLM/XI/2026",
      offset: 1,
      hari: 15,
      pengirim: "Pemerintah Desa Tamanmartani",
      perihal: "Undangan Musyawarah Perencanaan Pembangunan Desa",
      ringkasan:
        "Desa Tamanmartani mengundang perwakilan yayasan untuk menghadiri musyawarah perencanaan pembangunan di balai desa pada 2 Desember 2026.",
      status: "BELUM_DIBALAS",
      confidence: 0.79,
    },
    {
      jenis: "PB",
      nomorAsal: "095/TPQ/X/2026",
      offset: 2,
      hari: 26,
      pengirim: "TPQ Nurul Huda",
      perihal: "Pemberitahuan Perubahan Jadwal Munaqosyah",
      ringkasan:
        "Jadwal munaqosyah yang semula 26 Oktober dimajukan menjadi 24 Oktober 2026 karena bersamaan dengan kegiatan sekolah.",
      status: "BELUM_DIBALAS",
      confidence: 0.74,
    },
    {
      jenis: "IZ",
      nomorAsal: "031/SL-ALH/X/2026",
      offset: 2,
      hari: 9,
      pengirim: "SD Islam Al-Hikmah",
      perihal: "Permohonan Izin Penggunaan Lapangan",
      ringkasan:
        "SD Islam Al-Hikmah memohon izin memakai lapangan sekolah untuk kegiatan pramuka pada 17 Oktober 2026.",
      status: "PERLU_TINJAU",
      confidence: 0.48,
    },
    {
      jenis: "UD",
      nomorAsal: "027/YPI/XII/2026",
      offset: 0,
      hari: 7,
      pengirim: "Yayasan Pendidikan Islam Al-Hikmah",
      perihal: "Undangan Rapat Koordinasi Akhir Tahun",
      ringkasan:
        "Rapat koordinasi akhir tahun untuk seluruh kepala unit dilaksanakan pada 16 Desember 2026 pukul 13.00 WIB di Ruang Rapat Yayasan.",
      status: "BELUM_DIBALAS",
      confidence: 0.88,
    },
    {
      jenis: "UD",
      nomorAsal: "006/KOM/IX/2026",
      offset: 3,
      hari: 12,
      pengirim: "Komite Sekolah SMP Islam Al-Hikmah",
      perihal: "Usulan Program Semester Genap",
      ringkasan:
        "Komite sekolah mengusulkan tiga program semester genap: kelas parenting, bursa buku, dan pentas seni akhir tahun.",
      status: "SUDAH_DIBALAS",
      confidence: 0.81,
      balasanId: undanganMilad?.id ?? null,
    },
  ];

  for (const masuk of suratMasuk) {
    await db.arsipSuratMasuk.create({
      data: {
        jenisSuratId: jenis[masuk.jenis].id,
        nomorAsal: masuk.nomorAsal,
        tanggalAsal: tanggalBulanLalu(masuk.offset, masuk.hari),
        pengirim: masuk.pengirim,
        perihal: masuk.perihal,
        ringkasanAi: masuk.ringkasan,
        status: masuk.status,
        confidence: masuk.confidence,
        balasanSuratKeluarId: masuk.balasanId ?? null,
      },
    });
  }

  await db.pengguna.create({
    data: {
      username: ADMIN_USERNAME,
      nama: process.env.ADMIN_NAME ?? "Administrator Sekretariat",
      passwordHash: hashPassword(ADMIN_PASSWORD),
      peran: "ADMIN",
    },
  });

  await db.pengaturan.create({
    data: {
      id: 1,
      namaSitus: "Sekpim",
      deskripsi: "Generator surat dan arsip dinamis sekretariat pimpinan.",
      kataKunci: "surat, arsip, sekretariat, sekpim",
      alamat: "Jl. Kaliurang Km. 8, Kalasan, Sleman, D.I. Yogyakarta 55571",
      telepon: "(0274) 4459120",
      email: "sekretariat@alhikmah.sch.id",
    },
  });

  const jumlahKeluar = await db.arsipSuratKeluar.count();
  const jumlahMasuk = await db.arsipSuratMasuk.count();
  console.log(`Seed selesai: ${jumlahKeluar} surat keluar, ${jumlahMasuk} surat masuk.`);
  console.log(`Bulan berjalan: ${BULAN[sekarang.getMonth()]} ${sekarang.getFullYear()}`);
  console.log(`Akun masuk: ${ADMIN_USERNAME} (kata sandi dari ADMIN_PASSWORD).`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
