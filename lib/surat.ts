import { db } from "@/lib/db";
import { nomorLengkap } from "@/lib/classify";
import { paragrafDari, teksKeHtml } from "@/lib/template";
import { bacaBerkas, simpanBerkas } from "@/lib/storage";
import { buatPdf, type DataSurat } from "@/lib/pdf";
import { gabungLampiranPdf } from "@/lib/gabungPdf";
import { teksLampiran } from "@/lib/kategori";
import { bacaFormatJson, type FormatSurat } from "@/lib/formatSurat";
import type { Kertas } from "@/lib/config";

export function kodeInstansi(kop: { instansi: string } | null | undefined): string {
  if (!kop) return "SEKPIM";
  const kata = kop.instansi
    .split(/\s+/)
    .filter((k) => !/^(dan|di|the|of|yayasan|sekolah)$/i.test(k))
    .map((k) => k.charAt(0).toUpperCase())
    .join("")
    .replace(/[^A-Z]/g, "");
  return kata.slice(0, 4) || "SEKPIM";
}

/**
 * Ambil nomor urut berikutnya dengan row lock Postgres.
 * `SELECT ... FOR UPDATE` menahan baris sequence sampai transaksi selesai,
 * jadi dua admin yang menerbitkan bersamaan tidak pernah dapat nomor kembar.
 */
export async function ambilUrut(jenisSuratId: number, tahun: number, bulan: number): Promise<number> {
  return db.$transaction(async (tx) => {
    await tx.nomorSequence.upsert({
      where: { jenisSuratId_tahun_bulan: { jenisSuratId, tahun, bulan } },
      update: {},
      create: { jenisSuratId, tahun, bulan, lastNumber: 0 },
    });

    const baris = await tx.$queryRaw<Array<{ id: number; lastNumber: number }>>`
      SELECT "id", "lastNumber" FROM "NomorSequence"
      WHERE "jenisSuratId" = ${jenisSuratId} AND "tahun" = ${tahun} AND "bulan" = ${bulan}
      FOR UPDATE`;
    const sekarang = baris[0];
    if (!sekarang) throw new Error("Sequence nomor tidak ditemukan");

    const urut = sekarang.lastNumber + 1;
    await tx.nomorSequence.update({ where: { id: sekarang.id }, data: { lastNumber: urut } });
    return urut;
  });
}

export async function pratinjauNomor(jenisSuratId: number, tanggal: Date) {
  const jenis = await db.masterJenisSurat.findUnique({
    where: { id: jenisSuratId },
    include: { kop: true },
  });
  if (!jenis) return "";
  const sequence = await db.nomorSequence.findUnique({
    where: {
      jenisSuratId_tahun_bulan: {
        jenisSuratId,
        tahun: tanggal.getFullYear(),
        bulan: tanggal.getMonth(),
      },
    },
  });
  return nomorLengkap(
    (sequence?.lastNumber ?? 0) + 1,
    jenis.kodeSurat,
    kodeInstansi(jenis.kop),
    tanggal.getMonth(),
    tanggal.getFullYear(),
  );
}

/** Tarik angka urut dari nomor lama, untuk impor arsip keluar. */
export async function sinkronkanCounter(
  jenisSuratId: number,
  nomor: string,
  tanggal: Date,
): Promise<void> {
  const angka = /^0*(\d{1,4})/.exec(nomor.trim());
  if (!angka) return;
  const urut = Number(angka[1]);
  if (!Number.isFinite(urut) || urut <= 0) return;
  const tahun = tanggal.getFullYear();
  const bulan = tanggal.getMonth();

  await db.$transaction(async (tx) => {
    await tx.nomorSequence.upsert({
      where: { jenisSuratId_tahun_bulan: { jenisSuratId, tahun, bulan } },
      update: {},
      create: { jenisSuratId, tahun, bulan, lastNumber: 0 },
    });
    const baris = await tx.$queryRaw<Array<{ id: number; lastNumber: number }>>`
      SELECT "id", "lastNumber" FROM "NomorSequence"
      WHERE "jenisSuratId" = ${jenisSuratId} AND "tahun" = ${tahun} AND "bulan" = ${bulan}
      FOR UPDATE`;
    const sekarang = baris[0];
    if (sekarang && urut > sekarang.lastNumber) {
      await tx.nomorSequence.update({ where: { id: sekarang.id }, data: { lastNumber: urut } });
    }
  });
}

export async function dataSuratDari(
  arsip: {
    id: number;
    nomorLengkap: string;
    tanggal: Date;
    tujuan: string;
    perihal: string;
    isiPlain: string;
    kopId: number | null;
    ttdId: number | null;
    jenisSuratId: number;
    formatJson?: string | null;
  },
  opsi: { kertas: Kertas; kota: string },
): Promise<DataSurat | null> {
  const jenis = await db.masterJenisSurat.findUnique({
    where: { id: arsip.jenisSuratId },
    include: { kop: true, ttd: true },
  });

  const kopId = arsip.kopId ?? jenis?.defaultKopId ?? null;
  const kop = kopId
    ? await db.masterKop.findUnique({ where: { id: kopId } })
    : await db.masterKop.findFirst({
        where: { isActive: true },
        orderBy: [{ isDefault: "desc" }, { id: "asc" }],
      });

  const pejabat = arsip.ttdId
    ? await db.masterTtd.findUnique({ where: { id: arsip.ttdId } })
    : (jenis?.ttd ?? null);

  const jumlahLampiran = await db.lampiranSurat.count({ where: { suratId: arsip.id } });

  return {
    kertas: opsi.kertas,
    kota: opsi.kota,
    tanggal: arsip.tanggal,
    nomor: arsip.nomorLengkap,
    lampiran: teksLampiran(jumlahLampiran),
    perihal: arsip.perihal,
    tujuan: arsip.tujuan.split("\n").map((t) => t.trim()).filter(Boolean),
    paragraf: paragrafDari(arsip.isiPlain),
    format: bacaFormatJson(arsip.formatJson),
    kop: kop ?? jenis?.kop ?? null,
    pejabat: pejabat
      ? {
          nama: pejabat.namaPejabat,
          jabatan: pejabat.jabatan,
          nomorInduk: pejabat.nomorInduk,
          ttdPath: pejabat.ttdPath,
          stempelPath: pejabat.stempelPath,
        }
      : null,
  };
}

/** PDF surat lengkap: halaman surat lalu semua lampiran digabung di belakangnya. */
export async function buatPdfLengkap(
  arsip: Parameters<typeof dataSuratDari>[0],
  opsi: { kertas: Kertas; kota: string },
  dikunjungi: Set<number> = new Set(),
): Promise<Buffer | null> {
  const data = await dataSuratDari(arsip, opsi);
  if (!data) return null;
  const dasar = await buatPdf(data);
  const cabang = new Set(dikunjungi);
  cabang.add(arsip.id);

  const daftar = await db.lampiranSurat.findMany({
    where: { suratId: arsip.id },
    orderBy: { id: "asc" },
    include: { sumber: true },
  });
  const lampiran: Array<{ nama: string; tipe: string; buffer: Buffer }> = [];
  for (const item of daftar) {
    if (item.path) {
      const buffer = await bacaBerkas(item.path);
      if (buffer) lampiran.push({ nama: item.namaAsli, tipe: item.tipe, buffer });
      continue;
    }
    if (!item.sumber || cabang.has(item.sumber.id)) continue;
    // Surat lain dipakai seperti PDF-nya sendiri, termasuk lampirannya.
    // Bila PDF tersimpan belum ada, rakit surat itu lengkap dengan lampirannya.
    // Set `cabang` mencegah perakitan berulang bila surat saling melampirkan.
    let buffer = item.sumber.pdfPath ? await bacaBerkas(item.sumber.pdfPath) : null;
    if (!buffer) buffer = await buatPdfLengkap(item.sumber, opsi, cabang);
    if (buffer) lampiran.push({ nama: item.namaAsli, tipe: "PDF", buffer });
  }

  return gabungLampiranPdf(dasar, lampiran);
}

export async function simpanPdfArsip(
  arsip: Parameters<typeof dataSuratDari>[0],
  opsi: { kertas: Kertas; kota: string },
): Promise<string | null> {
  const berkas = await buatPdfLengkap(arsip, opsi);
  if (!berkas) return null;
  const path = await simpanBerkas(berkas, `surat-${arsip.nomorLengkap}.pdf`, "hasil");
  await db.arsipSuratKeluar.update({ where: { id: arsip.id }, data: { pdfPath: path } });
  return path;
}

export function htmlDari(teks: string): string {
  return teksKeHtml(teks);
}
