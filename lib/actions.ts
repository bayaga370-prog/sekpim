"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { klasifikasi, nomorLengkap } from "@/lib/classify";
import { ekstrakTeksPdf } from "@/lib/extract";
import { ambilBadanSurat } from "@/lib/template";
import { bacaBerkas, hapusBerkas, simpanBerkas } from "@/lib/storage";
import { detokenisasi, teksKeHtml } from "@/lib/template";
import { AMBANG_KEYAKINAN, KOTA_SURAT, STATUS_MASUK, type Kertas } from "@/lib/config";
import { ambilUrut, kodeInstansi, simpanPdfArsip, sinkronkanCounter } from "@/lib/surat";
import { bacaFormatJson } from "@/lib/formatSurat";
import { periksaBanyakAgenda, periksaBanyakLampiranSurat, periksaBanyakPdf, periksaBerkas } from "@/lib/upload";
import { ekstrakTeksLampiran, tipeLampiranDariEkstensi } from "@/lib/lampiran";
import { kategoriSah } from "@/lib/kategori";
import { lupakanSinggahan } from "@/lib/pengaturan";
import { hariIniInput, parseTanggal } from "@/lib/format";
import {
  HASH_PALSU,
  asalPermintaanSah,
  buatSesi,
  catatPercobaan,
  hapusSesi,
  ipDariHeader,
  terlaluBanyakPercobaan,
  verifikasiPassword,
  wajibAksi,
} from "@/lib/auth";
import { idPositif, tujuanRedirectAman } from "@/lib/security";

function sidikBerkas(buffer: Buffer): string {
  return createHash("sha256").update(buffer).digest("hex");
}

function teks(formData: FormData, key: string, fallback = "", maks = 500): string {
  const nilai = formData.get(key);
  if (typeof nilai !== "string") return fallback;
  const bersih = nilai.trim();
  if (!bersih) return fallback;
  return bersih.slice(0, maks);
}

function angka(formData: FormData, key: string): number | null {
  return idPositif(formData.get(key));
}

const PERAN_ADMIN = ["ADMIN"] as const;
const PERAN_OPERASIONAL = ["ADMIN", "OPERATOR"] as const;

function segarkanSemua() {
  revalidatePath("/", "layout");
}

function galatLogin(pesan: string): never {
  redirect(`/login?galat=${encodeURIComponent(pesan)}`);
}

export async function masuk(formData: FormData) {
  if (!(await asalPermintaanSah())) {
    galatLogin("Permintaan masuk tidak sah. Muat ulang halaman lalu coba lagi.");
  }
  const username = teks(formData, "username", "", 60).toLowerCase();
  const password = teks(formData, "password", "", 200);
  const tujuan = tujuanRedirectAman(teks(formData, "lanjut", "/", 500));

  const ip = await ipDariHeader();
  if (await terlaluBanyakPercobaan(ip, username)) {
    galatLogin("Terlalu banyak percobaan gagal. Tunggu 15 menit lalu coba lagi.");
  }
  if (!username || !password) galatLogin("Nama pengguna dan kata sandi wajib diisi.");

  // Query lewat Prisma selalu berparameter, jadi input tidak bisa jadi SQL.
  const pengguna = await db.pengguna.findUnique({ where: { username } });
  // Selalu jalankan scrypt (dengan hash palsu bila akun tidak ada) agar waktu respons sama.
  const cocok = await verifikasiPassword(password, pengguna?.passwordHash ?? HASH_PALSU);

  if (!pengguna || !cocok) {
    await catatPercobaan(ip, username, false, pengguna?.id);
    // Perlambat tebakan beruntun.
    await new Promise((resolve) => setTimeout(resolve, 500));
    galatLogin("Nama pengguna atau kata sandi salah.");
  }

  await catatPercobaan(ip, username, true, pengguna.id);
  await buatSesi(pengguna.id);
  redirect(tujuan);
}

export async function keluar() {
  if (!(await asalPermintaanSah())) redirect("/login?galat=Permintaan+tidak+sah");
  await hapusSesi();
  redirect("/login");
}

export async function simpanPengaturan(formData: FormData) {
  await wajibAksi(PERAN_ADMIN);
  const namaSitus = teks(formData, "namaSitus", "", 80);
  const deskripsi = teks(formData, "deskripsi", "", 300);
  const email = teks(formData, "email", "", 120);
  if (!namaSitus || !deskripsi) {
    redirect("/pengaturan?galat=Nama+situs+dan+deskripsi+wajib+diisi");
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    redirect("/pengaturan?galat=Format+email+tidak+valid");
  }

  const logo = await periksaBerkas(formData.get("logo"), "gambar");
  if (!logo.ok && logo.galat !== "Berkas belum dipilih") {
    redirect(`/pengaturan?galat=${encodeURIComponent(`Logo: ${logo.galat}`)}`);
  }
  const favicon = await periksaBerkas(formData.get("favicon"), "gambar");
  if (!favicon.ok && favicon.galat !== "Berkas belum dipilih") {
    redirect(`/pengaturan?galat=${encodeURIComponent(`Favicon: ${favicon.galat}`)}`);
  }

  const data = {
    namaSitus,
    deskripsi,
    kataKunci: teks(formData, "kataKunci", "", 240) || null,
    alamat: teks(formData, "alamat", "", 200) || null,
    telepon: teks(formData, "telepon", "", 120) || null,
    email: email || null,
    ...(logo.ok ? { logoPath: await simpanBerkas(logo.buffer, logo.nama, "aset") } : {}),
    ...(favicon.ok ? { faviconPath: await simpanBerkas(favicon.buffer, favicon.nama, "aset") } : {}),
  };

  await db.pengaturan.upsert({ where: { id: 1 }, update: data, create: { id: 1, ...data } });
  lupakanSinggahan();
  segarkanSemua();
  redirect("/pengaturan?simpan=1");
}

export async function tambahJenisSurat(formData: FormData) {
  await wajibAksi(PERAN_ADMIN);
  const namaJenis = teks(formData, "namaJenis", "", 80);
  if (!namaJenis) redirect("/jenis?galat=Nama+jenis+wajib+diisi");
  const kodeInput = teks(formData, "kodeSurat", "", 8).toUpperCase();
  const kodeSurat = kodeInput || namaJenis.slice(0, 2).toUpperCase();
  if (!/^[A-Z0-9]{1,8}$/.test(kodeSurat)) redirect("/jenis?galat=Kode+surat+tidak+valid");
  const defaultKopId = angka(formData, "defaultKopId");
  const defaultTtdId = angka(formData, "defaultTtdId");
  const dasar = teks(
    formData,
    "latestBaseText",
    "Dengan hormat,\n\n{{isi}}\n\nDemikian surat ini kami sampaikan. Atas perhatiannya kami ucapkan terima kasih.\n\nHormat kami,",
    20000,
  );
  const dasarBadan = ambilBadanSurat(dasar);

  try {
    await db.masterJenisSurat.create({
      data: { namaJenis, kodeSurat, defaultKopId, defaultTtdId, latestBaseText: dasarBadan },
    });
  } catch {
    redirect("/jenis?galat=Jenis+surat+sudah+ada");
  }
  segarkanSemua();
  redirect("/jenis?simpan=1");
}

export async function simpanJenisSurat(formData: FormData) {
  await wajibAksi(PERAN_ADMIN);
  const id = angka(formData, "id");
  if (!id) redirect("/jenis?galat=Data+tidak+ditemukan");
  const namaJenis = teks(formData, "namaJenis", "", 80);
  const kodeSurat = teks(formData, "kodeSurat", "", 8).toUpperCase();
  const latestBaseText = teks(formData, "latestBaseText", "", 20000);
  if (!namaJenis || !kodeSurat) redirect("/jenis?galat=Nama+dan+kode+jenis+wajib+diisi");
  if (!/^[A-Z0-9]{1,8}$/.test(kodeSurat)) redirect("/jenis?galat=Kode+surat+tidak+valid");

  try {
    const badanBaru = ambilBadanSurat(latestBaseText);
    await db.masterJenisSurat.update({
      where: { id },
      data: {
        namaJenis,
        kodeSurat,
        defaultKopId: angka(formData, "defaultKopId"),
        defaultTtdId: angka(formData, "defaultTtdId"),
        latestBaseText: badanBaru,
      },
    });
  } catch {
    redirect(`/jenis?galat=Gagal+menyimpan+perubahan`);
  }
  segarkanSemua();
  redirect("/jenis?simpan=1");
}

export async function simpanKop(formData: FormData) {
  await wajibAksi(PERAN_ADMIN);
  const id = angka(formData, "id");
  const namaUnit = teks(formData, "namaUnit", "", 80);
  const instansi = teks(formData, "instansi", "", 150);
  if (!namaUnit || !instansi) redirect("/kop-ttd?galat=Nama+unit+dan+instansi+wajib+diisi");

  const berkas = await periksaBerkas(formData.get("gambar"), "gambar");
  if (!berkas.ok && berkas.galat !== "Berkas belum dipilih") {
    redirect(`/kop-ttd?galat=${encodeURIComponent(`Gambar kop: ${berkas.galat}`)}`);
  }
  const gambarPath = berkas.ok ? await simpanBerkas(berkas.buffer, berkas.nama, "aset") : undefined;

  const mintaDefault = formData.get("isDefault") === "on";
  // Kop default wajib aktif agar pilihan pengguna tidak diam-diam diabaikan.
  const isActive = formData.get("isActive") === "on" || mintaDefault;
  const isDefault = mintaDefault;
  const data = {
    namaUnit,
    instansi,
    subInstansi: teks(formData, "subInstansi", "", 150) || null,
    alamat: teks(formData, "alamat", "", 300) || null,
    kontak: teks(formData, "kontak", "", 200) || null,
    isActive,
    isDefault,
    ...(gambarPath ? { gambarPath } : {}),
  };

  await db.$transaction(async (tx) => {
    if (isDefault) {
      // Kunci agar dua admin yang menyimpan bersamaan tetap menghasilkan satu default.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(918273645)::text AS kunci`;
      await tx.masterKop.updateMany({ data: { isDefault: false } });
    }
    if (id) await tx.masterKop.update({ where: { id }, data });
    else await tx.masterKop.create({ data });
  });
  segarkanSemua();
  redirect("/kop-ttd?simpan=kop");
}

export async function simpanTtd(formData: FormData) {
  await wajibAksi(PERAN_ADMIN);
  const id = angka(formData, "id");
  const namaPejabat = teks(formData, "namaPejabat", "", 120);
  const jabatan = teks(formData, "jabatan", "", 120);
  if (!namaPejabat || !jabatan) redirect("/kop-ttd?galat=Nama+dan+jabatan+wajib+diisi");

  const ttd = await periksaBerkas(formData.get("ttd"), "gambar");
  if (!ttd.ok && ttd.galat !== "Berkas belum dipilih") {
    redirect(`/kop-ttd?galat=${encodeURIComponent(`Tanda tangan: ${ttd.galat}`)}`);
  }
  const stempel = await periksaBerkas(formData.get("stempel"), "gambar");
  if (!stempel.ok && stempel.galat !== "Berkas belum dipilih") {
    redirect(`/kop-ttd?galat=${encodeURIComponent(`Stempel: ${stempel.galat}`)}`);
  }

  const data = {
    namaPejabat,
    jabatan,
    nomorInduk: teks(formData, "nomorInduk", "", 60) || null,
    ...(ttd.ok ? { ttdPath: await simpanBerkas(ttd.buffer, ttd.nama, "aset") } : {}),
    ...(stempel.ok ? { stempelPath: await simpanBerkas(stempel.buffer, stempel.nama, "aset") } : {}),
  };

  if (id) await db.masterTtd.update({ where: { id }, data });
  else await db.masterTtd.create({ data });
  segarkanSemua();
  redirect("/kop-ttd?simpan=ttd");
}

async function pastikanJenis(nama: string, kode: string, teksDasar: string) {
  const namaBersih = nama.slice(0, 80);
  const ada = await db.masterJenisSurat.findUnique({ where: { namaJenis: namaBersih } });
  if (ada) return ada;
  const kop = await db.masterKop.findFirst({
    where: { isActive: true },
    orderBy: [{ isDefault: "desc" }, { id: "asc" }],
  });
  const ttd = await db.masterTtd.findFirst({ orderBy: { id: "asc" } });
  try {
    return await db.masterJenisSurat.create({
      data: {
        namaJenis: namaBersih,
        kodeSurat:
          (kode || nba(namaBersih)).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4) || "SU",
        defaultKopId: kop?.id ?? null,
        defaultTtdId: ttd?.id ?? null,
        latestBaseText: teksDasar.trim().slice(0, 8000) || "Dengan hormat,\n\n{{isi}}\n\nHormat kami,",
      },
    });
  } catch {
    return db.masterJenisSurat.findUniqueOrThrow({ where: { namaJenis: namaBersih } });
  }
}

function nba(nama: string) {
  return (
    nama
      .split(/\s+/)
      .map((k) => k.charAt(0).toUpperCase())
      .join("")
      .replace(/[^A-Z]/g, "")
      .slice(0, 3) || "SU"
  );
}

export async function unggahArsip(formData: FormData) {
  await wajibAksi(PERAN_OPERASIONAL);
  const daftar = await periksaBanyakPdf(formData.getAll("berkas"));
  if (daftar.siap.length === 0) {
    const sebab = daftar.ditolak[0] ?? "Pilih minimal satu PDF";
    redirect(`/inisiasi?galat=${encodeURIComponent(`Tidak ada berkas valid. ${sebab}.`)}`);
  }

  const arahPilihan = teks(formData, "arah", "OTOMATIS", 20);
  if (!["OTOMATIS", "SURAT_MASUK", "SURAT_KELUAR"].includes(arahPilihan)) {
    redirect("/inisiasi?galat=Arah+surat+tidak+valid");
  }
  const kops = await db.masterKop.findMany({ select: { instansi: true } });
  const instansiKunci = kops.map((k) => k.instansi);

  let masuk = 0;
  let keluar = 0;
  let tinjau = 0;
  let ocr = 0;
  let dilewati = daftar.ditolak.length;
  // Batasi total waktu satu unggahan agar OCR beruntun tidak menggantung server.
  const batasWaktuUnggah = 4 * 60 * 1000;
  const mulaiUnggah = Date.now();

  for (const berkas of daftar.siap) {
    const sisaWaktu = batasWaktuUnggah - (Date.now() - mulaiUnggah);
    if (sisaWaktu <= 0) {
      dilewati += 1;
      continue;
    }
    const isiBerkas = berkas.buffer;
    let teksPdf = "";
    let pindai = false;
    let sumberOcr = false;
    try {
      const hasil = await ekstrakTeksPdf(new Uint8Array(isiBerkas), { batasWaktuOcrMs: sisaWaktu });
      teksPdf = hasil.teks;
      pindai = hasil.kemungkinanPindai;
      sumberOcr = hasil.sumberOcr;
      if (sumberOcr) ocr += 1;
      if (hasil.halaman > 100) {
        dilewati += 1;
        continue;
      }
    } catch {
      pindai = true;
    }

    const hasil = klasifikasi(teksPdf, {
      namaFile: berkas.nama,
      instansiKunci,
      teksOcr: sumberOcr,
    });
    if (arahPilihan !== "OTOMATIS") {
      hasil.arah = arahPilihan === "SURAT_MASUK" ? "SURAT_MASUK" : "SURAT_KELUAR";
    }

    const jenis = await pastikanJenis(hasil.jenis.nama, hasil.jenis.kode, teksPdf.slice(0, 6000));
    const ringkasan = hasil.ringkasan.slice(0, 240);
    const badan = ambilBadanSurat(teksPdf).slice(0, 20000);

    if (hasil.arah === "SURAT_MASUK") {
      const nomorAsal = (hasil.nomor || "Tanpa nomor").slice(0, 80);
      const pengirim = (hasil.pengirim || "Belum diketahui").slice(0, 120);
      // Bandingkan isi berkas, bukan hanya nomor/tanggal/pengirim: dua surat
      // berbeda bisa sama-sama "Tanpa nomor" pada tanggal yang sama.
      const sidikBaru = sidikBerkas(isiBerkas);
      const kandidat = await db.arsipSuratMasuk.findMany({
        where: { nomorAsal, pengirim, tanggalAsal: hasil.tanggal, pdfPath: { not: null } },
        select: { pdfPath: true },
      });
      let duplikatMasuk = false;
      for (const kandidatItem of kandidat) {
        if (!kandidatItem.pdfPath) continue;
        const isiLama = await bacaBerkas(kandidatItem.pdfPath);
        if (isiLama && sidikBerkas(isiLama) === sidikBaru) {
          duplikatMasuk = true;
          break;
        }
      }
      if (duplikatMasuk) {
        dilewati += 1;
        continue;
      }
      const status = pindai && !sumberOcr ? "PERLU_TINJAU" : hasil.confidence < AMBANG_KEYAKINAN ? "PERLU_TINJAU" : "BELUM_DIBALAS";
      if (status === "PERLU_TINJAU") tinjau += 1;
      const simpanPath = await simpanBerkas(isiBerkas, berkas.nama, "arsip");
      await db.arsipSuratMasuk.create({
        data: {
          jenisSuratId: jenis.id,
          nomorAsal,
          tanggalAsal: hasil.tanggal,
          pengirim,
          perihal: (hasil.perihal || "Tanpa perihal").slice(0, 200),
          ringkasanAi: ringkasan,
          pdfPath: simpanPath,
          status,
          confidence: hasil.confidence,
        },
      });
      masuk += 1;
    } else {
      const nomor = (hasil.nomor || `IMPOR-${Date.now()}-${keluar + 1}`).slice(0, 80);
      const sebelumnya = await db.arsipSuratKeluar.findFirst({
        where: { jenisSuratId: jenis.id },
        orderBy: { tanggal: "desc" },
        select: { tanggal: true },
      });
      const duplikat = await db.arsipSuratKeluar.findUnique({ where: { nomorLengkap: nomor } });
      if (duplikat) {
        dilewati += 1;
        continue;
      }
      const simpanPath = await simpanBerkas(isiBerkas, berkas.nama, "arsip");
      await db.arsipSuratKeluar.create({
        data: {
          jenisSuratId: jenis.id,
          nomorLengkap: nomor,
          tanggal: hasil.tanggal,
          tujuan: (hasil.tujuan || "Belum diketahui").slice(0, 600),
          perihal: (hasil.perihal || "Tanpa perihal").slice(0, 200),
          isiPlain: badan || ringkasan,
          isiHtml: teksKeHtml(badan || ringkasan),
          pdfPath: simpanPath,
          status: "IMPOR",
        },
      });
      await sinkronkanCounter(jenis.id, nomor, hasil.tanggal);
      if ((!sebelumnya || hasil.tanggal >= sebelumnya.tanggal) && badan.trim()) {
        await db.masterJenisSurat.update({
          where: { id: jenis.id },
          data: { latestBaseText: badan.slice(0, 6000) },
        });
      }
      keluar += 1;
    }
  }

  segarkanSemua();
  redirect(
    `/inisiasi?selesai=1&masuk=${masuk}&keluar=${keluar}&tinjau=${tinjau}&dilewati=${dilewati}&ocr=${ocr}`,
  );
}

export async function tinjauSuratMasuk(formData: FormData) {
  await wajibAksi(PERAN_OPERASIONAL);
  const id = angka(formData, "id");
  if (!id) redirect("/inisiasi?galat=Data+tidak+ditemukan");
  const tanggalInput = teks(formData, "tanggalAsal", hariIniInput(), 20);
  const tanggalAsal = parseTanggal(tanggalInput) ?? new Date(NaN);
  if (Number.isNaN(tanggalAsal.getTime())) redirect("/inisiasi?galat=Tanggal+tidak+valid");
  const jenisId = angka(formData, "jenisSuratId");
  if (jenisId && !(await db.masterJenisSurat.findUnique({ where: { id: jenisId }, select: { id: true } }))) {
    redirect("/inisiasi?galat=Jenis+surat+tidak+ditemukan");
  }
  const status = teks(formData, "status", "BELUM_DIBALAS", 20);
  if (!(status in STATUS_MASUK)) redirect("/inisiasi?galat=Status+tidak+valid");

  await db.arsipSuratMasuk.update({
    where: { id },
    data: {
      nomorAsal: teks(formData, "nomorAsal", "Tanpa nomor", 80),
      tanggalAsal,
      pengirim: teks(formData, "pengirim", "Belum diketahui", 120),
      perihal: teks(formData, "perihal", "Tanpa perihal", 200),
      jenisSuratId: jenisId,
      status,
      ringkasanAi: teks(formData, "ringkasan", "", 1000) || null,
    },
  });
  segarkanSemua();
  redirect("/inisiasi?simpan=tinjau");
}

function bacaVariabel(mentah: string): Record<string, string> {
  let data: unknown;
  try {
    data = JSON.parse(mentah || "{}");
  } catch {
    return {};
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return {};
  const hasil: Record<string, string> = {};
  for (const [kunci, nilai] of Object.entries(data).slice(0, 100)) {
    if (!/^[a-zA-Z0-9_]{1,40}$/.test(kunci) || typeof nilai !== "string") continue;
    hasil[kunci] = nilai.slice(0, 5000);
  }
  return hasil;
}

export async function terbitkanSurat(formData: FormData) {
  await wajibAksi(PERAN_OPERASIONAL);
  const jenisSuratId = angka(formData, "jenisSuratId");
  const tujuan = teks(formData, "tujuan", "", 5000);
  const perihal = teks(formData, "perihal", "", 5000);
  const badan = teks(formData, "body", "", 100000).replace(/\r\n?/g, "\n");

  // Validasi server: browser bisa dimatikan, jadi semua field wajib diperiksa ulang.
  const galat: string[] = [];
  if (!jenisSuratId) galat.push("jenis surat");
  if (tujuan.length < 2) galat.push("tujuan");
  if (perihal.length < 3) galat.push("perihal");
  if (badan.length < 10) galat.push("badan surat");
  if (tujuan.length > 600) galat.push("tujuan terlalu panjang");
  if (perihal.length > 200) galat.push("perihal terlalu panjang");
  if (badan.length > 20000) galat.push("badan surat terlalu panjang");

  const tanggalInput = teks(formData, "tanggal", hariIniInput(), 10);
  const tanggal = /^\d{4}-\d{2}-\d{2}$/.test(tanggalInput) ? parseTanggal(tanggalInput) : null;
  if (!tanggal || Number.isNaN(tanggal.getTime()) || Math.abs(tanggal.getTime() - Date.now()) > 1000 * 60 * 60 * 24 * 366 * 5) {
    galat.push("tanggal tidak valid");
  }
  if (galat.length > 0) {
    redirect(`/surat/baru?galat=${encodeURIComponent(`Periksa: ${galat.join(", ")}.`)}`);
  }

  const jenis = await db.masterJenisSurat.findUnique({ where: { id: jenisSuratId! }, include: { kop: true } });
  if (!jenis) redirect("/surat/baru?galat=Jenis+surat+tidak+ditemukan");

  const kopId = angka(formData, "kopId");
  const ttdId = angka(formData, "ttdId");
  if (ttdId && !(await db.masterTtd.findUnique({ where: { id: ttdId }, select: { id: true } }))) {
    redirect("/surat/baru?galat=Penandatangan+tidak+ditemukan");
  }
  const kertas = (teks(formData, "kertas", "A4", 10) === "F4" ? "F4" : "A4") as Kertas;
  const amanTanggal = tanggal!;
  const masukId = angka(formData, "masukId");
  if (masukId && !(await db.arsipSuratMasuk.findUnique({ where: { id: masukId }, select: { id: true } }))) {
    redirect("/surat/baru?galat=Surat+masuk+tidak+ditemukan");
  }
  const variabel = bacaVariabel(teks(formData, "variabel", "{}", 60000));
  const formatMentah = teks(formData, "format", "", 4000);
  const format = formatMentah ? bacaFormatJson(formatMentah) : bacaFormatJson(null);

  const kop = kopId ? await db.masterKop.findUnique({ where: { id: kopId } }) : jenis.kop;
  if (kopId && !kop) redirect("/surat/baru?galat=Kop+surat+tidak+ditemukan");
  const kode = kodeInstansi(kop);

  let arsipId = 0;
  let nomor = "";

  for (let percobaan = 0; percobaan < 5; percobaan += 1) {
    const urut = await ambilUrut(jenis.id, amanTanggal.getFullYear(), amanTanggal.getMonth());
    nomor = nomorLengkap(urut, jenis.kodeSurat, kode, amanTanggal.getMonth(), amanTanggal.getFullYear());
    try {
      const dibuat = await db.arsipSuratKeluar.create({
        data: {
          jenisSuratId: jenis.id,
          nomorLengkap: nomor,
          tanggal: amanTanggal,
          tujuan,
          perihal,
          isiPlain: badan,
          isiHtml: teksKeHtml(badan),
          variabelJson: JSON.stringify(variabel),
          formatJson: JSON.stringify(format),
          kopId: kop?.id ?? null,
          ttdId,
          status: "TERBIT",
        },
      });
      arsipId = dibuat.id;
      break;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") continue;
      throw error;
    }
  }

  if (!arsipId) redirect("/surat/baru?galat=Nomor+surat+bentrok,+coba+lagi");

  const arsip = await db.arsipSuratKeluar.findUniqueOrThrow({ where: { id: arsipId } });
  let ditolak = 0;
  try {
    ditolak = (await simpanLampiranSurat(arsipId, formData)).ditolak;
  } catch (error) {
    console.error("Lampiran gagal disimpan saat terbit", error);
  }
  try {
    // Cache hanya untuk A4; F4 selalu dirakit ulang saat diunduh.
    if (kertas === "A4") await simpanPdfArsip(arsip, { kertas, kota: KOTA_SURAT });
  } catch (error) {
    console.error("PDF gagal dibuat saat terbit", error);
    await kosongkanCachePdf(arsipId);
  }

  await db.masterJenisSurat.update({
    where: { id: jenis.id },
    data: { latestBaseText: ambilBadanSurat(detokenisasi(badan, variabel)).slice(0, 8000) },
  });

  if (masukId) {
    await db.arsipSuratMasuk.update({
      where: { id: masukId },
      data: { status: "SUDAH_DIBALAS", balasanSuratKeluarId: arsipId },
    });
  }

  segarkanSemua();
  redirect(`/surat/${arsipId}?terbit=1${ditolak > 0 ? `&ditolak=${ditolak}` : ""}`);
}

/** Kosongkan cache PDF agar dibuat baru saat diunduh. */
async function kosongkanCachePdf(suratId: number) {
  try {
    await db.arsipSuratKeluar.update({ where: { id: suratId }, data: { pdfPath: null } });
  } catch (error) {
    console.error("Gagal mengosongkan cache PDF", error);
  }
}

/** Simpan lampiran surat dari unggahan berkas dan dari surat arsip yang dipilih. */
async function simpanLampiranSurat(
  suratId: number,
  formData: FormData,
): Promise<{ tersimpan: number; ditolak: number }> {
  const daftar = await periksaBanyakLampiranSurat(formData.getAll("lampiran"));
  let tersimpan = 0;

  for (const berkas of daftar.siap) {
    const tipe = tipeLampiranDariEkstensi(berkas.ekstensi);
    const simpanPath = await simpanBerkas(berkas.buffer, berkas.nama, "surat");
    try {
      await db.lampiranSurat.create({
        data: {
          suratId,
          namaAsli: berkas.namaAsli,
          path: simpanPath,
          tipe,
          ukuran: berkas.buffer.length,
        },
      });
      tersimpan += 1;
    } catch (error) {
      await hapusBerkas(simpanPath);
      console.error("Gagal menyimpan lampiran surat", error);
    }
  }

  const idSumberUnik = Array.from(
    new Set(
      formData
        .getAll("lampiranSurat")
        .map((nilai) => idPositif(nilai))
        .filter((nilai): nilai is number => Boolean(nilai)),
    ),
  ).filter((id) => id !== suratId);
  const idSumber = idSumberUnik.slice(0, 10);
  const lebihSumber = Math.max(0, idSumberUnik.length - 10);
  if (idSumber.length > 0) {
    const sumber = await db.arsipSuratKeluar.findMany({
      where: { id: { in: idSumber } },
      select: { id: true, nomorLengkap: true },
    });
    for (const item of sumber) {
      await db.lampiranSurat.create({
        data: {
          suratId,
          sumberSuratId: item.id,
          namaAsli: `Surat ${item.nomorLengkap}.pdf`,
          tipe: "PDF",
        },
      });
      tersimpan += 1;
    }
  }

  return { tersimpan, ditolak: daftar.ditolak.length + lebihSumber };
}

export async function unggahLampiranSurat(formData: FormData) {
  await wajibAksi(PERAN_OPERASIONAL);
  const suratId = angka(formData, "suratId");
  if (!suratId) redirect("/arsip?galat=Surat+tidak+ditemukan");
  const arsip = await db.arsipSuratKeluar.findUnique({ where: { id: suratId } });
  if (!arsip) redirect("/arsip?galat=Surat+tidak+ditemukan");

  const { tersimpan, ditolak } = await simpanLampiranSurat(suratId, formData);
  if (tersimpan === 0) {
    redirect(`/surat/${suratId}?galat=${encodeURIComponent("Tidak ada lampiran valid. Pilih PDF atau gambar.")}`);
  }

  try {
    await simpanPdfArsip(arsip, { kertas: "A4", kota: KOTA_SURAT });
  } catch (error) {
    console.error("PDF gagal dibuat ulang setelah lampiran", error);
    await kosongkanCachePdf(suratId);
  }
  segarkanSemua();
  redirect(`/surat/${suratId}?lampiran=${tersimpan}&ditolak=${ditolak}`);
}

export async function hapusLampiranSurat(formData: FormData) {
  await wajibAksi(PERAN_ADMIN);
  const id = angka(formData, "id");
  if (!id) redirect("/arsip?galat=Data+tidak+ditemukan");
  const lampiran = await db.lampiranSurat.findUnique({
    where: { id },
    select: { id: true, suratId: true, path: true },
  });
  if (!lampiran) redirect("/arsip?galat=Lampiran+tidak+ditemukan");

  await db.lampiranSurat.deleteMany({ where: { id } });
  if (lampiran.path) await hapusBerkas(lampiran.path);

  const arsip = await db.arsipSuratKeluar.findUnique({ where: { id: lampiran.suratId } });
  if (arsip) {
    try {
      await simpanPdfArsip(arsip, { kertas: "A4", kota: KOTA_SURAT });
    } catch (error) {
      console.error("PDF gagal dibuat ulang setelah hapus lampiran", error);
      await kosongkanCachePdf(lampiran.suratId);
    }
  }
  segarkanSemua();
  redirect(`/surat/${lampiran.suratId}?hapusLampiran=1`);
}

export async function ubahNomorSurat(formData: FormData) {
  await wajibAksi(PERAN_ADMIN);
  const id = angka(formData, "id");
  const nomor = teks(formData, "nomorLengkap", "", 80);
  if (!id) redirect("/arsip?galat=Data+tidak+ditemukan");
  if (!nomor) redirect(`/surat/${id}?galat=Nomor+wajib+diisi`);
  if (!/^[A-Za-z0-9][A-Za-z0-9./()\- ]{0,79}$/.test(nomor)) {
    redirect(`/surat/${id}?galat=Format+nomor+tidak+valid`);
  }

  const bentrok = await db.arsipSuratKeluar.findFirst({
    where: { nomorLengkap: nomor, NOT: { id } },
    select: { id: true },
  });
  if (bentrok) redirect(`/surat/${id}?galat=Nomor+sudah+digunakan`);

  const arsip = await db.arsipSuratKeluar.findUnique({ where: { id } });
  if (!arsip) redirect("/arsip?galat=Data+tidak+ditemukan");

  await db.arsipSuratKeluar.update({ where: { id }, data: { nomorLengkap: nomor } });
  const terbaru = await db.arsipSuratKeluar.findUnique({ where: { id } });
  if (terbaru) {
    try {
      await simpanPdfArsip(terbaru, { kertas: "A4", kota: KOTA_SURAT });
    } catch (error) {
      console.error("PDF gagal dibuat ulang", error);
    }
  }
  segarkanSemua();
  redirect(`/surat/${id}?simpan=nomor`);
}

export async function tambahAgenda(formData: FormData) {
  await wajibAksi(PERAN_OPERASIONAL);
  const tanggalJamInput = teks(formData, "tanggalJam", "", 30);
  const tanggalJam = new Date(tanggalJamInput);
  if (Number.isNaN(tanggalJam.getTime())) redirect("/agenda?galat=Tanggal+jam+tidak+valid");
  const keteranganAcara = teks(formData, "keteranganAcara", "", 1000);
  const tempat = teks(formData, "tempat", "", 200);
  const penanggungJawab = teks(formData, "penanggungJawab", "", 120);
  const pimpinan = teks(formData, "pimpinan", "", 120) || null;
  if (!keteranganAcara || !tempat || !penanggungJawab) {
    redirect("/agenda?galat=Semua+field+wajib+diisi");
  }
  await db.agendaPimpinan.create({
    data: { tanggalJam, keteranganAcara, tempat, penanggungJawab, pimpinan },
  });
  segarkanSemua();
  redirect("/agenda?simpan=1");
}

export async function hapusAgenda(formData: FormData) {
  await wajibAksi(PERAN_ADMIN);
  const id = angka(formData, "id");
  if (!id) redirect("/agenda?galat=Data+tidak+ditemukan");
  const lampiran = await db.lampiranAgenda.findMany({
    where: { agendaId: id },
    select: { path: true },
  });
  await db.agendaPimpinan.deleteMany({ where: { id } });
  await Promise.all(lampiran.map((item) => hapusBerkas(item.path)));
  segarkanSemua();
  redirect("/agenda?hapus=1");
}

export async function unggahLampiranAgenda(formData: FormData) {
  await wajibAksi(PERAN_OPERASIONAL);
  const agendaId = angka(formData, "agendaId");
  if (!agendaId) redirect("/agenda?galat=Agenda+tidak+ditemukan");
  const agenda = await db.agendaPimpinan.findUnique({
    where: { id: agendaId },
    select: { id: true },
  });
  if (!agenda) redirect("/agenda?galat=Agenda+tidak+ditemukan");

  const kategori = teks(formData, "kategori", "", 30);
  if (!kategoriSah(kategori)) {
    redirect(`/agenda/${agendaId}?galat=Kategori+lampiran+tidak+valid`);
  }

  const daftar = await periksaBanyakAgenda(formData.getAll("berkas"));
  if (daftar.siap.length === 0) {
    const sebab = daftar.ditolak[0] ?? "Pilih minimal satu berkas";
    redirect(`/agenda/${agendaId}?galat=${encodeURIComponent(`Tidak ada berkas valid. ${sebab}.`)}`);
  }

  let tersimpan = 0;
  for (const berkas of daftar.siap) {
    const tipe = tipeLampiranDariEkstensi(berkas.ekstensi);
    const isiTeks = await ekstrakTeksLampiran(berkas.buffer, tipe);
    const simpanPath = await simpanBerkas(berkas.buffer, berkas.nama, "agenda");
    try {
      await db.lampiranAgenda.create({
        data: {
          agendaId,
          namaAsli: berkas.namaAsli,
          path: simpanPath,
          tipe,
          kategori,
          isiTeks: isiTeks || null,
          ukuran: berkas.buffer.length,
        },
      });
      tersimpan += 1;
    } catch (error) {
      await hapusBerkas(simpanPath);
      console.error("Gagal menyimpan lampiran agenda", error);
    }
  }

  if (tersimpan === 0) {
    redirect(`/agenda/${agendaId}?galat=${encodeURIComponent("Lampiran gagal disimpan")}`);
  }
  segarkanSemua();
  redirect(`/agenda/${agendaId}?lampiran=${tersimpan}&ditolak=${daftar.ditolak.length}`);
}

export async function ubahKategoriLampiran(formData: FormData) {
  await wajibAksi(PERAN_OPERASIONAL);
  const id = angka(formData, "id");
  const kategori = teks(formData, "kategori", "", 30);
  if (!id || !kategoriSah(kategori)) {
    redirect("/agenda?galat=Data+lampiran+tidak+valid");
  }
  const lampiran = await db.lampiranAgenda.findUnique({
    where: { id },
    select: { agendaId: true },
  });
  if (!lampiran) redirect("/agenda?galat=Lampiran+tidak+ditemukan");
  await db.lampiranAgenda.update({ where: { id }, data: { kategori } });
  segarkanSemua();
  redirect(`/agenda/${lampiran.agendaId}?kategori=1`);
}

export async function hapusLampiranAgenda(formData: FormData) {
  await wajibAksi(PERAN_ADMIN);
  const id = angka(formData, "id");
  if (!id) redirect("/agenda?galat=Data+tidak+ditemukan");
  const lampiran = await db.lampiranAgenda.findUnique({
    where: { id },
    select: { id: true, agendaId: true, path: true },
  });
  if (!lampiran) redirect("/agenda?galat=Lampiran+tidak+ditemukan");
  await db.lampiranAgenda.deleteMany({ where: { id } });
  await hapusBerkas(lampiran.path);
  segarkanSemua();
  redirect(`/agenda/${lampiran.agendaId}?hapusLampiran=1`);
}

export async function ubahStatusMasuk(formData: FormData) {
  await wajibAksi(PERAN_OPERASIONAL);
  const id = angka(formData, "id");
  const status = teks(formData, "status", "", 20);
  if (!id || !status || !(status in STATUS_MASUK)) redirect("/arsip?galat=Status+tidak+valid");
  await db.arsipSuratMasuk.update({ where: { id }, data: { status } });
  segarkanSemua();
  redirect(`/arsip?tab=masuk&simpan=status`);
}

export async function reEkstrakSemuaArsip() {
  await wajibAksi(PERAN_ADMIN);
  const arsipKeluar = await db.arsipSuratKeluar.findMany({
    where: { pdfPath: { not: null } },
    select: { id: true, pdfPath: true },
    orderBy: [{ tanggal: "desc" }, { id: "desc" }],
  });
  const arsipMasuk = await db.arsipSuratMasuk.findMany({
    where: { pdfPath: { not: null } },
    select: { id: true, pdfPath: true },
  });
  const kops = await db.masterKop.findMany({ select: { instansi: true } });
  const instansiKunci = kops.map((k) => k.instansi);

  let keluarBerhasil = 0, keluarGagal = 0, masukBerhasil = 0, masukGagal = 0;

  // Re-ekstrak hanya memperbarui isi arsip. Template latestBaseText tidak disentuh
  // karena teks hasil ekstraksi PDF sudah kehilangan penanda {{variabel}}.
  for (const arsip of arsipKeluar) {
    try {
      if (!arsip.pdfPath) { keluarGagal++; continue; }
      const buffer = await bacaBerkas(arsip.pdfPath);
      if (!buffer) { keluarGagal++; continue; }
      const { teks: teksBaru } = await ekstrakTeksPdf(new Uint8Array(buffer));
      const badanBaru = ambilBadanSurat(teksBaru);
      if (!badanBaru.trim()) { keluarGagal++; continue; }
      await db.arsipSuratKeluar.update({
        where: { id: arsip.id },
        data: { isiPlain: badanBaru, isiHtml: teksKeHtml(badanBaru) },
      });
      keluarBerhasil++;
    } catch (e) { console.error("Gagal re-ekstrak keluar " + arsip.id, e); keluarGagal++; }
  }

  for (const arsip of arsipMasuk) {
    try {
      if (!arsip.pdfPath) { masukGagal++; continue; }
      const buffer = await bacaBerkas(arsip.pdfPath);
      if (!buffer) { masukGagal++; continue; }
      const ek = await ekstrakTeksPdf(new Uint8Array(buffer));
      if (!ek.teks.trim()) { masukGagal++; continue; }
      const hasil = klasifikasi(ek.teks, { instansiKunci, teksOcr: ek.sumberOcr });
      const data: Record<string, unknown> = {};
      if (hasil.nomor) data.nomorAsal = hasil.nomor;
      if (hasil.perihal && hasil.perihal !== "Tanpa perihal") data.perihal = hasil.perihal;
      if (hasil.pengirim && hasil.pengirim !== "Belum diketahui") data.pengirim = hasil.pengirim;
      if (hasil.ringkasan) data.ringkasanAi = hasil.ringkasan.slice(0, 240);
      // Do not overwrite tanggal/status/jenis with guesses; only fill readable fields.
      if (Object.keys(data).length) await db.arsipSuratMasuk.update({ where: { id: arsip.id }, data: data as never });
      masukBerhasil++;
    } catch (e) { console.error("Gagal re-ekstrak masuk " + arsip.id, e); masukGagal++; }
  }

  segarkanSemua();
  return { berhasil: keluarBerhasil + masukBerhasil, gagal: keluarGagal + masukGagal, keluarBerhasil, keluarGagal, masukBerhasil, masukGagal, total: arsipKeluar.length + arsipMasuk.length };
}
