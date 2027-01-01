import Link from "next/link";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { Notice } from "@/components/Notice";
import { FormSurat, type JenisOpsi, type KopOpsi, type MasukOpsi, type TtdOpsi } from "@/components/FormSurat";
import { formatTanggal } from "@/lib/format";
import { pratinjauNomor } from "@/lib/surat";
import { KOTA_SURAT } from "@/lib/config";
import { idPositif } from "@/lib/security";

export const dynamic = "force-dynamic";

function hariIni(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default async function BuatSuratPage({
  searchParams,
}: {
  searchParams: Promise<{ jenis?: string; masuk?: string; acuan?: string; galat?: string }>;
}) {
  const params = await searchParams;
  const acuanId = idPositif(params.acuan);
  const jenisAwalId = idPositif(params.jenis);
  const masukId = idPositif(params.masuk);

  const [jenisDb, kopsDb, ttidsDb, masukDb, acuan, suratLamaDb] = await Promise.all([
    db.masterJenisSurat.findMany({ orderBy: { namaJenis: "asc" } }),
    db.masterKop.findMany({ orderBy: [{ isDefault: "desc" }, { id: "asc" }] }),
    db.masterTtd.findMany({ orderBy: { id: "asc" } }),
    db.arsipSuratMasuk.findMany({
      where: { status: { in: ["BELUM_DIBALAS", "PERLU_TINJAU"] } },
      orderBy: { tanggalAsal: "desc" },
      take: 20,
    }),
    acuanId ? db.arsipSuratKeluar.findUnique({ where: { id: acuanId } }) : Promise.resolve(null),
    db.arsipSuratKeluar.findMany({
      orderBy: [{ tanggal: "desc" }, { id: "desc" }],
      take: 100,
      select: { id: true, nomorLengkap: true, perihal: true },
    }),
  ]);

  const pratinjau = await Promise.all(jenisDb.map((j) => pratinjauNomor(j.id, new Date())));
  const nomorPratinjau: Record<string, string> = {};
  jenisDb.forEach((j, index) => {
    nomorPratinjau[String(j.id)] = pratinjau[index];
  });

  const jenis: JenisOpsi[] = jenisDb.map((j) => ({
    id: j.id,
    nama: j.namaJenis,
    kode: j.kodeSurat,
    dasar: acuan && acuan.jenisSuratId === j.id ? acuan.isiPlain : j.latestBaseText,
    kopId: j.defaultKopId,
    ttdId: j.defaultTtdId,
  }));

  const kops: KopOpsi[] = kopsDb.map((k) => ({
    id: k.id,
    namaUnit: k.namaUnit,
    instansi: k.instansi,
    subInstansi: k.subInstansi,
    alamat: k.alamat,
    kontak: k.kontak,
    gambarPath: k.gambarPath,
    isDefault: k.isDefault,
  }));

  const ttids: TtdOpsi[] = ttidsDb.map((t) => ({
    id: t.id,
    nama: t.namaPejabat,
    jabatan: t.jabatan,
    nomorInduk: t.nomorInduk,
    ttdPath: t.ttdPath,
    stempelPath: t.stempelPath,
  }));

  const masuk: MasukOpsi[] = masukDb.map((m) => ({
    id: m.id,
    nomor: m.nomorAsal,
    tanggal: formatTanggal(m.tanggalAsal),
    pengirim: m.pengirim,
    perihal: m.perihal,
    jenisId: m.jenisSuratId,
    ringkasan: m.ringkasanAi,
  }));

  const suratLama = suratLamaDb.map((s) => ({ id: s.id, nomor: s.nomorLengkap, perihal: s.perihal }));
  const jenisMasuk = masukId ? masukDb.find((m) => m.id === masukId)?.jenisSuratId ?? undefined : undefined;

  return (
    <>
      <PageHeader
        eyebrow="Modul 3 - 6"
        title="Buat surat"
        sub="Pilih jenis, isi poin perubahan, lalu periksa pratinjau. Nomor urut dan tanggal diisi otomatis saat surat terbit."
        actions={
          <Link className="btn" href="/jenis">
            Ubah acuan teks
          </Link>
        }
      />

      <div className="content">
        {params.galat ? <Notice tone="seal">{params.galat.slice(0, 300)}</Notice> : null}
        {acuan ? (
          <Notice tone="info">
            Acuan diambil dari surat <span className="mono">{acuan.nomorLengkap}</span> - {acuan.perihal}. Acuan
            otomatis terbaru untuk jenis ini tidak dipakai pada sesi ini.
          </Notice>
        ) : null}
        {jenis.length === 0 ? (
          <Notice tone="warn">
            Belum ada jenis surat. Tambahkan dulu di <Link href="/jenis">Jenis surat</Link> atau unggah arsip PDF
            lama di <Link href="/inisiasi">Inisiasi arsip</Link>.
          </Notice>
        ) : (
          <FormSurat
            jenis={jenis}
            kops={kops}
            ttids={ttids}
            masuk={masuk}
            suratLama={suratLama}
            nomorPratinjau={nomorPratinjau}
            awal={{
              jenisId: jenisAwalId ?? acuan?.jenisSuratId ?? jenisMasuk ?? undefined,
              masukId: masukId ?? undefined,
              dasarOverride: acuan?.isiPlain,
              tanggal: hariIni(),
              kota: KOTA_SURAT,
            }}
          />
        )}
      </div>
    </>
  );
}
