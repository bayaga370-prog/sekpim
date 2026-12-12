"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { klasifikasi, nomorLengkap } from "@/lib/classify";
import { ekstrakTeksPdf } from "@/lib/extract";
import { ambilBadanSurat } from "@/lib/template";
import { bacaBerkas, simpanBerkas } from "@/lib/storage";
import { detokenisasi, teksKeHtml } from "@/lib/template";
import { AMBANG_KEYAKINAN, KOTA_SURAT, type Kertas } from "@/lib/config";
import { ambilUrut, dataSuratDari, kodeInstansi, simpanPdfArsip, sinkronkanCounter } from "@/lib/surat";
import { buatPdf } from "@/lib/pdf";
import { bacaFormatJson, normalFormat } from "@/lib/formatSurat";
import { periksaBanyakPdf, periksaBerkas } from "@/lib/upload";
import { lupakanSinggahan } from "@/lib/pengaturan";
import {
  buatSesi,
  catatPercobaan,
  hapusSesi,
  ipDariHeader,
  terlaluBanyakPercobaan,
  verifikasiPassword,
} from "@/lib/auth";

function teks(formData: FormData, key: string, fallback = ""): string {
  const nilai = formData.get(key);
  return typeof nilai === "string" && nilai.trim() ? nilai.trim() : fallback;
}

function angka(formData: FormData, key: string): number | null {
  const nilai = teks(formData, key);
  if (!nilai || nilai === "0") return null;
  const n = Number(nilai);
  return Number.isFinite(n) ? n : null;
}

function segarkanSemua() {
  revalidatePath("/", "layout");
}

function galatLogin(pesan: string): never {
  redirect(`/login?galat=${encodeURIComponent(pesan)}`);
}

export async function masuk(formData: FormData) {
  const username = teks(formData, "username").toLowerCase().slice(0, 60);
  const password = teks(formData, "password");
  const lanjut = teks(formData, "lanjut", "/");
  const tujuan = lanjut.startsWith("/") && !lanjut.startsWith("//") ? lanjut : "/";

  const ip = await ipDariHeader();
  if (await terlaluBanyakPercobaan(ip)) {
    galatLogin("Terlalu banyak percobaan gagal. Tunggu 15 menit lalu coba lagi.");
  }
  if (!username || !password) galatLogin("Nama pengguna dan kata sandi wajib diisi.");

  // Query lewat Prisma selalu berparameter, jadi input tidak bisa jadi SQL.
  const pengguna = await db.pengguna.findUnique({ where: { username } });
  const cocok = pengguna ? await verifikasiPassword(password, pengguna.passwordHash) : false;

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
  await hapusSesi();
  redirect("/login");
}

export async function simpanPengaturan(formData: FormData) {
  const namaSitus = teks(formData, "namaSitus");
  const deskripsi = teks(formData, "deskripsi");
  if (!namaSitus || !deskripsi) {
    redirect("/pengaturan?galat=Nama+situs+dan+deskripsi+wajib+diisi");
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
    kataKunci: teks(formData, "kataKunci") || null,
    alamat: teks(formData, "alamat") || null,
    telepon: teks(formData, "telepon") || null,
    email: teks(formData, "email") || null,
    ...(logo.ok ? { logoPath: await simpanBerkas(logo.buffer, logo.nama, "aset") } : {}),
    ...(favicon.ok ? { faviconPath: await simpanBerkas(favicon.buffer, favicon.nama, "aset") } : {}),
  };

  await db.pengaturan.upsert({ where: { id: 1 }, update: data, create: { id: 1, ...data } });
  lupakanSinggahan();
  segarkanSemua();
  redirect("/pengaturan?simpan=1");
}

export async function tambahJenisSurat(formData: FormData) {
  const namaJenis = teks(formData, "namaJenis");
  if (!namaJenis) redirect("/jenis?galat=Nama+jenis+wajib+diisi");
  const kodeSurat = teks(formData, "kodeSurat", namaJenis.slice(0, 2).toUpperCase());
  const defaultKopId = angka(formData, "defaultKopId");
  const defaultTtdId = angka(formData, "defaultTtdId");
  const dasar = teks(
    formData,
    "latestBaseText",
    "Dengan hormat,\n\n{{isi}}\n\nDemikian surat ini kami sampaikan. Atas perhatiannya kami ucapkan terima kasih.\n\nHormat kami,",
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
  const id = angka(formData, "id");
  if (!id) redirect("/jenis?galat=Data+tidak+ditemukan");
  const namaJenis = teks(formData, "namaJenis");
  const kodeSurat = teks(formData, "kodeSurat").toUpperCase();
  const latestBaseText = teks(formData, "latestBaseText");
  if (!namaJenis || !kodeSurat) redirect("/jenis?galat=Nama+dan+kode+jenis+wajib+diisi");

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
  const id = angka(formData, "id");
  const namaUnit = teks(formData, "namaUnit");
  const instansi = teks(formData, "instansi");
  if (!namaUnit || !instansi) redirect("/kop-ttd?galat=Nama+unit+dan+instansi+wajib+diisi");

  const berkas = await periksaBerkas(formData.get("gambar"), "gambar");
  if (!berkas.ok && berkas.galat !== "Berkas belum dipilih") {
    redirect(`/kop-ttd?galat=${encodeURIComponent(`Gambar kop: ${berkas.galat}`)}`);
  }
  const gambarPath = berkas.ok ? await simpanBerkas(berkas.buffer, berkas.nama, "aset") : undefined;

  const data = {
    namaUnit,
    instansi,
    subInstansi: teks(formData, "subInstansi") || null,
    alamat: teks(formData, "alamat") || null,
    kontak: teks(formData, "kontak") || null,
    isActive: formData.get("isActive") === "on",
    ...(gambarPath ? { gambarPath } : {}),
  };

  if (id) await db.masterKop.update({ where: { id }, data });
  else await db.masterKop.create({ data });
  segarkanSemua();
  redirect("/kop-ttd?simpan=kop");
}

export async function simpanTtd(formData: FormData) {
  const id = angka(formData, "id");
  const namaPejabat = teks(formData, "namaPejabat");
  const jabatan = teks(formData, "jabatan");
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
    nomorInduk: teks(formData, "nomorInduk") || null,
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
  const kop = await db.masterKop.findFirst({ where: { isActive: true }, orderBy: { id: "asc" } });
  const ttd = await db.masterTtd.findFirst({ orderBy: { id: "asc" } });
  try {
    return await db.masterJenisSurat.create({
      data: {
        namaJenis: namaBersih,
        kodeSurat: (kode || nba(namaBersih)).toUpperCase().slice(0, 4),
        defaultKopId: kop?.id ?? null,
        defaultTtdId: ttd?.id ?? null,
        latestBaseText: teksDasar.trim() || "Dengan hormat,\n\n{{isi}}\n\nHormat kami,",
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
  const daftar = await periksaBanyakPdf(formData.getAll("berkas"));
  if (daftar.siap.length === 0) {
    const sebab = daftar.ditolak[0] ?? "Pilih minimal satu PDF";
    redirect(`/inisiasi?galat=${encodeURIComponent(`Tidak ada berkas valid. ${sebab}.`)}`);
  }

  const arahPilihan = teks(formData, "arah", "OTOMATIS");
  const kops = await db.masterKop.findMany({ select: { instansi: true } });
  const instansiKunci = kops.map((k) => k.instansi);

  let masuk = 0;
  let keluar = 0;
  let tinjau = 0;
  let ocr = 0;
  let dilewati = daftar.ditolak.length;

  for (const berkas of daftar.siap) {
    const isiBerkas = berkas.buffer;
    let teksPdf = "";
    let pindai = false;
    let sumberOcr = false;
    try {
      const hasil = await ekstrakTeksPdf(new Uint8Array(isiBerkas));
      teksPdf = hasil.teks;
      pindai = hasil.kemungkinanPindai;
      sumberOcr = hasil.sumberOcr;
      if (sumberOcr) ocr += 1;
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

    const jenis = await pastikanJenis(hasil.jenis.nama, hasil.jenis.kode, teksPdf);
    const simpanPath = await simpanBerkas(isiBerkas, berkas.nama, "arsip");
    const ringkasan = hasil.ringkasan.slice(0, 240);

    if (hasil.arah === "SURAT_MASUK") {
      const status = pindai && !sumberOcr ? "PERLU_TINJAU" : hasil.confidence < AMBANG_KEYAKINAN ? "PERLU_TINJAU" : "BELUM_DIBALAS";
      if (status === "PERLU_TINJAU") tinjau += 1;
      await db.arsipSuratMasuk.create({
        data: {
          jenisSuratId: jenis.id,
          nomorAsal: hasil.nomor || "Tanpa nomor",
          tanggalAsal: hasil.tanggal,
          pengirim: hasil.pengirim || "Belum diketahui",
          perihal: hasil.perihal,
          ringkasanAi: ringkasan,
          pdfPath: simpanPath,
          status,
          confidence: hasil.confidence,
        },
      });
      masuk += 1;
    } else {
      const nomor = hasil.nomor || `IMPOR-${Date.now()}-${keluar + 1}`;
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
      await db.arsipSuratKeluar.create({
        data: {
          jenisSuratId: jenis.id,
          nomorLengkap: nomor,
          tanggal: hasil.tanggal,
          tujuan: hasil.tujuan || "Belum diketahui",
          perihal: hasil.perihal,
          isiPlain: ambilBadanSurat(teksPdf) || ringkasan,
          isiHtml: teksKeHtml(ambilBadanSurat(teksPdf) || ringkasan),
          pdfPath: simpanPath,
          status: "IMPOR",
        },
      });
      await sinkronkanCounter(jenis.id, nomor, hasil.tanggal);
      if ((!sebelumnya || hasil.tanggal >= sebelumnya.tanggal) && ambilBadanSurat(teksPdf).trim()) {
        await db.masterJenisSurat.update({
          where: { id: jenis.id },
          data: { latestBaseText: ambilBadanSurat(teksPdf).slice(0, 6000) },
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
  const id = angka(formData, "id");
  if (!id) redirect("/inisiasi?galat=Data+tidak+ditemukan");
  const tanggalAsal = new Date(teks(formData, "tanggalAsal", new Date().toISOString().slice(0, 10)));
  const jenisId = angka(formData, "jenisSuratId");

  await db.arsipSuratMasuk.update({
    where: { id },
    data: {
      nomorAsal: teks(formData, "nomorAsal", "Tanpa nomor"),
      tanggalAsal: Number.isNaN(tanggalAsal.getTime()) ? new Date() : tanggalAsal,
      pengirim: teks(formData, "pengirim", "Belum diketahui"),
      perihal: teks(formData, "perihal", "Tanpa perihal"),
      jenisSuratId: jenisId,
      status: teks(formData, "status", "BELUM_DIBALAS"),
      ringkasanAi: teks(formData, "ringkasan") || null,
    },
  });
  segarkanSemua();
  redirect("/inisiasi?simpan=tinjau");
}

export async function terbitkanSurat(formData: FormData) {
  const jenisSuratId = angka(formData, "jenisSuratId");
  const tujuan = teks(formData, "tujuan");
  const perihal = teks(formData, "perihal");
  const badan = teks(formData, "body").replace(/\r\n?/g, "\n");

  // Validasi server: browser bisa dimatikan, jadi semua field wajib diperiksa ulang.
  const galat: string[] = [];
  if (!jenisSuratId) galat.push("jenis surat");
  if (tujuan.length < 2) galat.push("tujuan");
  if (perihal.length < 3) galat.push("perihal");
  if (badan.length < 10) galat.push("badan surat");
  if (tujuan.length > 600) galat.push("tujuan terlalu panjang");
  if (perihal.length > 200) galat.push("perihal terlalu panjang");
  if (badan.length > 20000) galat.push("badan surat terlalu panjang");

  const tanggalInput = teks(formData, "tanggal", new Date().toISOString().slice(0, 10));
  const tanggal = new Date(tanggalInput);
  if (Number.isNaN(tanggal.getTime()) || Math.abs(tanggal.getTime() - Date.now()) > 1000 * 60 * 60 * 24 * 366 * 5) {
    galat.push("tanggal tidak valid");
  }
  if (galat.length > 0) {
    redirect(`/surat/baru?galat=${encodeURIComponent(`Periksa: ${galat.join(", ")}.`)}`);
  }

  const jenis = await db.masterJenisSurat.findUnique({ where: { id: jenisSuratId! }, include: { kop: true } });
  if (!jenis) redirect("/surat/baru?galat=Jenis+surat+tidak+ditemukan");

  const kopId = angka(formData, "kopId");
  const ttdId = angka(formData, "ttdId");
  if (ttdId && !(await db.masterTtd.findUnique({ where: { id: ttdId } }))) {
    redirect("/surat/baru?galat=Penandatangan+tidak+ditemukan");
  }
  const kertas = (teks(formData, "kertas", "A4") === "F4" ? "F4" : "A4") as Kertas;
  const amanTanggal = tanggal;
  const masukId = angka(formData, "masukId");
  const variabel = (() => {
    try {
      return JSON.parse(teks(formData, "variabel", "{}")) as Record<string, string>;
    } catch {
      return {};
    }
  })();
  const formatMentah = teks(formData, "format", "");
  const format = formatMentah ? normalFormat(JSON.parse(formatMentah)) : bacaFormatJson(null);

  const kop = kopId ? await db.masterKop.findUnique({ where: { id: kopId } }) : jenis.kop;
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
  try {
    const data = await dataSuratDari(arsip, { kertas, kota: KOTA_SURAT });
    if (data) {
      const berkas = await buatPdf(data);
      const pdfPath = await simpanBerkas(berkas, `surat-${nomor}.pdf`, "hasil");
      await db.arsipSuratKeluar.update({ where: { id: arsipId }, data: { pdfPath } });
    }
  } catch (error) {
    console.error("PDF gagal dibuat saat terbit", error);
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
  redirect(`/surat/${arsipId}?terbit=1`);
}

export async function ubahNomorSurat(formData: FormData) {
  const id = angka(formData, "id");
  const nomor = teks(formData, "nomorLengkap");
  if (!id) redirect("/arsip?galat=Data+tidak+ditemukan");
  if (!nomor) redirect(`/surat/${id}?galat=Nomor+wajib+diisi`);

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
  const tanggalJamInput = teks(formData, "tanggalJam");
  const tanggalJam = new Date(tanggalJamInput);
  if (Number.isNaN(tanggalJam.getTime())) redirect("/agenda?galat=Tanggal+jam+tidak+valid");
  const keteranganAcara = teks(formData, "keteranganAcara");
  const tempat = teks(formData, "tempat");
  const penanggungJawab = teks(formData, "penanggungJawab");
  if (!keteranganAcara || !tempat || !penanggungJawab) {
    redirect("/agenda?galat=Semua+field+wajib+diisi");
  }
  await db.agendaPimpinan.create({
    data: { tanggalJam, keteranganAcara, tempat, penanggungJawab },
  });
  segarkanSemua();
  redirect("/agenda?simpan=1");
}

export async function hapusAgenda(formData: FormData) {
  const id = angka(formData, "id");
  if (!id) redirect("/agenda?galat=Data+tidak+ditemukan");
  await db.agendaPimpinan.delete({ where: { id } });
  segarkanSemua();
  redirect("/agenda?hapus=1");
}

export async function ubahStatusMasuk(formData: FormData) {
  const id = angka(formData, "id");
  const status = teks(formData, "status");
  if (!id || !status) redirect("/arsip?galat=Status+tidak+valid");
  await db.arsipSuratMasuk.update({ where: { id }, data: { status } });
  segarkanSemua();
  redirect(`/arsip?tab=masuk&simpan=status`);
}

export async function reEkstrakSemuaArsip() {
  const arsipKeluar = await db.arsipSuratKeluar.findMany({
    where: { pdfPath: { not: null } },
    select: { id: true, pdfPath: true, jenisSuratId: true, tanggal: true },
    orderBy: [{ tanggal: "desc" }, { id: "desc" }],
  });
  const arsipMasuk = await db.arsipSuratMasuk.findMany({
    where: { pdfPath: { not: null } },
    select: { id: true, pdfPath: true },
  });
  const kops = await db.masterKop.findMany({ select: { instansi: true } });
  const instansiKunci = kops.map((k) => k.instansi);

  let keluarBerhasil = 0, keluarGagal = 0, masukBerhasil = 0, masukGagal = 0;

  // Latest Keluar per jenis = first in desc order
  const latestPerJenis = new Map<number, number>();
  for (const a of arsipKeluar) if (!latestPerJenis.has(a.jenisSuratId)) latestPerJenis.set(a.jenisSuratId, a.id);

  for (const arsip of arsipKeluar) {
    try {
      if (!arsip.pdfPath) { keluarGagal++; continue; }
      const buffer = await bacaBerkas(arsip.pdfPath);
      if (!buffer) { keluarGagal++; continue; }
      const { teks: teksBaru } = await ekstrakTeksPdf(new Uint8Array(buffer));
      const badanBaru = ambilBadanSurat(teksBaru);
      if (!badanBaru.trim()) { keluarGagal++; continue; }
      const isLatest = latestPerJenis.get(arsip.jenisSuratId) === arsip.id;
      await db.$transaction(async (tx) => {
        await tx.arsipSuratKeluar.update({ where: { id: arsip.id }, data: { isiPlain: badanBaru, isiHtml: teksKeHtml(badanBaru) } });
        if (isLatest) await tx.masterJenisSurat.update({ where: { id: arsip.jenisSuratId }, data: { latestBaseText: badanBaru.slice(0, 8000) } });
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
