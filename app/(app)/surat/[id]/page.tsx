import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download, FileText, PenLine, RotateCcw } from "lucide-react";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { ubahNomorSurat } from "@/lib/actions";
import { Notice } from "@/components/Notice";
import { PaperPreview } from "@/components/PaperPreview";
import { formatTanggal } from "@/lib/format";
import { KOTA_SURAT, STATUS_KELUAR } from "@/lib/config";
import { paragrafDari } from "@/lib/template";
import { bacaFormatJson } from "@/lib/formatSurat";
import { idPositif } from "@/lib/security";
import { wajibMasuk } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function DetailSurat({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ terbit?: string; simpan?: string; galat?: string; kertas?: string }>;
}) {
  const pengguna = await wajibMasuk();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const nomorId = idPositif(id);
  if (!nomorId) notFound();

  const arsip = await db.arsipSuratKeluar.findUnique({
    where: { id: nomorId },
    include: { jenis: { include: { kop: true, ttd: true } }, ttd: true },
  });
  if (!arsip) notFound();

  const [kop, balasanDari] = await Promise.all([
    arsip.kopId
      ? db.masterKop.findUnique({ where: { id: arsip.kopId } })
      : Promise.resolve(arsip.jenis.kop),
    db.arsipSuratMasuk.findFirst({ where: { balasanSuratKeluarId: arsip.id } }),
  ]);
  const pejabat = arsip.ttd ?? arsip.jenis.ttd;
  const kertas: "A4" | "F4" = query.kertas === "F4" ? "F4" : "A4";

  return (
    <>
      <PageHeader
        eyebrow={`${arsip.jenis.namaJenis} · ${formatTanggal(arsip.tanggal)}`}
        title={arsip.perihal}
        sub={`Nomor ${arsip.nomorLengkap}`}
        actions={
          <>
            <Link className="btn" href="/arsip">
              <ArrowLeft size={15} strokeWidth={1.5} aria-hidden />
              Buku agenda
            </Link>
            <Link className="btn btn-primary" href={`/surat/baru?acuan=${arsip.id}`}>
              <RotateCcw size={15} strokeWidth={1.5} aria-hidden />
              Buat surat serupa
            </Link>
          </>
        }
      />

      <div className="content">
        {query.terbit ? (
          <Notice tone="ok">
            Surat terbit dengan nomor <span className="mono">{arsip.nomorLengkap}</span>. PDF sudah dibuat dan
            acuan jenis {arsip.jenis.namaJenis} kini memakai teks surat ini.
          </Notice>
        ) : null}
        {query.simpan === "nomor" ? <Notice tone="ok">Nomor surat diperbarui.</Notice> : null}
        {query.galat ? <Notice tone="seal">{query.galat.slice(0, 300)}</Notice> : null}

        <div className="grid-2">
          <div className="panel">
            <div className="panel-head">
              <h2 className="panel-title">Dokumen</h2>
              <div className="row" style={{ gap: 6 }}>
                <a className="btn btn-sm" href={`/api/surat/${arsip.id}/pdf`} target="_blank" rel="noreferrer">
                  <Download size={14} strokeWidth={1.5} aria-hidden />
                  PDF A4
                </a>
                <a
                  className="btn btn-sm"
                  href={`/api/surat/${arsip.id}/pdf?kertas=F4`}
                  target="_blank"
                  rel="noreferrer"
                >
                  PDF F4
                </a>
                <a className="btn btn-sm" href={`/api/surat/${arsip.id}/docx`}>
                  DOCX
                </a>
              </div>
            </div>
            <div className="paper-scroll paper-fit">
              <PaperPreview
                kop={kop}
                pejabat={
                  pejabat
                    ? {
                        nama: pejabat.namaPejabat,
                        jabatan: pejabat.jabatan,
                        nomorInduk: pejabat.nomorInduk,
                        ttdPath: pejabat.ttdPath,
                        stempelPath: pejabat.stempelPath,
                      }
                    : null
                }
                kota={KOTA_SURAT}
                nomor={arsip.nomorLengkap}
                tanggal={arsip.tanggal}
                perihal={arsip.perihal}
                tujuan={arsip.tujuan.split("\n").map((t) => t.trim()).filter(Boolean)}
                paragraf={paragrafDari(arsip.isiPlain)}
                kertas={kertas}
                format={bacaFormatJson(arsip.formatJson)}
              />
            </div>
          </div>

          <div className="stack">
            <section className="panel">
              <div className="panel-head">
                <h2 className="panel-title">Data surat</h2>
                <span className="status" data-tone={arsip.status === "TERBIT" ? "ok" : "warn"}>
                  {STATUS_KELUAR[arsip.status] ?? arsip.status}
                </span>
              </div>
              <div className="panel-body">
                <dl className="meta-list">
                  <dt>Nomor</dt>
                  <dd className="mono">{arsip.nomorLengkap}</dd>
                  <dt>Tanggal</dt>
                  <dd>{formatTanggal(arsip.tanggal)}</dd>
                  <dt>Jenis</dt>
                  <dd>
                    {arsip.jenis.namaJenis} <span className="mono muted">({arsip.jenis.kodeSurat})</span>
                  </dd>
                  <dt>Tujuan</dt>
                  <dd style={{ whiteSpace: "pre-line" }}>{arsip.tujuan}</dd>
                  <dt>Kop</dt>
                  <dd>{kop?.namaUnit ?? "-"}</dd>
                  <dt>Penandatangan</dt>
                  <dd>
                    {pejabat ? `${pejabat.namaPejabat} - ${pejabat.jabatan}` : "Belum ditentukan"}
                  </dd>
                  <dt>PDF</dt>
                  <dd>
                    {arsip.pdfPath ? (
                      <a className="cell-title" href={`/api/berkas/${arsip.pdfPath}`} target="_blank" rel="noreferrer">
                        Buka berkas tersimpan
                      </a>
                    ) : (
                      "Dibuat saat diunduh"
                    )}
                  </dd>
                </dl>
              </div>
            </section>

            {balasanDari ? (
              <section className="panel">
                <div className="panel-head">
                  <h2 className="panel-title">Surat yang dibalas</h2>
                </div>
                <div className="panel-body stack-sm">
                  <div className="list-title">{balasanDari.perihal}</div>
                  <div className="list-meta mono">{balasanDari.nomorAsal}</div>
                  <div className="list-meta">
                    {balasanDari.pengirim} · {formatTanggal(balasanDari.tanggalAsal)}
                  </div>
                  <Link className="btn btn-sm" href={`/arsip?tab=masuk&q=${encodeURIComponent(balasanDari.nomorAsal)}`}>
                    Lihat di arsip masuk
                  </Link>
                </div>
              </section>
            ) : null}

            {pengguna.peran === "ADMIN" ? (
              <section className="panel">
                <div className="panel-head">
                  <h2 className="panel-title">Ubah nomor surat</h2>
                </div>
                <div className="panel-body stack-sm">
                  <p className="hint">Gunakan bila penomoran otomatis tidak sesuai. PDF akan dibuat ulang.</p>
                  <form action={ubahNomorSurat} className="stack-sm">
                    <input type="hidden" name="id" value={arsip.id} />
                    <input className="input" name="nomorLengkap" defaultValue={arsip.nomorLengkap} required maxLength={80} />
                    <button className="btn btn-sm btn-primary" type="submit">
                      Simpan nomor
                    </button>
                  </form>
                </div>
              </section>
            ) : null}

            <section className="panel">
              <div className="panel-head">
                <h2 className="panel-title">Acuan berikutnya</h2>
              </div>
              <div className="panel-body stack-sm">
                <p className="hint">
                  Teks surat ini sudah disimpan sebagai acuan terbaru untuk jenis {arsip.jenis.namaJenis}. Surat
                  berikutnya memakai gaya bahasa dan susunannya.
                </p>
                <Link className="btn btn-sm" href={`/surat/baru?jenis=${arsip.jenisSuratId}`}>
                  <PenLine size={14} strokeWidth={1.5} aria-hidden />
                  Buat dari acuan ini
                </Link>
                <Link className="btn btn-sm btn-ghost" href={`/jenis`}>
                  <FileText size={14} strokeWidth={1.5} aria-hidden />
                  Periksa teks acuan
                </Link>
              </div>
            </section>
          </div>
        </div>
      </div>
    </>
  );
}
