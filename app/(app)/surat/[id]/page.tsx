import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download, FileText, PenLine, RotateCcw, Upload } from "lucide-react";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { hapusLampiranSurat, ubahNomorSurat, unggahLampiranSurat } from "@/lib/actions";
import { Notice } from "@/components/Notice";
import { PaperPreview } from "@/components/PaperPreview";
import { formatTanggal } from "@/lib/format";
import { KOTA_SURAT, STATUS_KELUAR } from "@/lib/config";
import { paragrafDari } from "@/lib/template";
import { bacaFormatJson } from "@/lib/formatSurat";
import { teksLampiran } from "@/lib/kategori";
import { idPositif } from "@/lib/security";
import { wajibMasuk } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function DetailSurat({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    terbit?: string;
    simpan?: string;
    galat?: string;
    kertas?: string;
    lampiran?: string;
    ditolak?: string;
    hapusLampiran?: string;
  }>;
}) {
  const pengguna = await wajibMasuk();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const nomorId = idPositif(id);
  if (!nomorId) notFound();

  const arsip = await db.arsipSuratKeluar.findUnique({
    where: { id: nomorId },
    include: {
      jenis: { include: { kop: true, ttd: true } },
      ttd: true,
      lampiran: {
        orderBy: { id: "asc" },
        include: { sumber: { select: { id: true, nomorLengkap: true } } },
      },
    },
  });
  if (!arsip) notFound();

  const [kop, balasanDari, suratLain] = await Promise.all([
    arsip.kopId
      ? db.masterKop.findUnique({ where: { id: arsip.kopId } })
      : Promise.resolve(arsip.jenis.kop),
    db.arsipSuratMasuk.findFirst({ where: { balasanSuratKeluarId: arsip.id } }),
    db.arsipSuratKeluar.findMany({
      where: { NOT: { id: arsip.id } },
      orderBy: [{ tanggal: "desc" }, { id: "desc" }],
      take: 100,
      select: { id: true, nomorLengkap: true, perihal: true },
    }),
  ]);
  const jumlahDitolak = /^\d{1,3}$/.test(query.ditolak ?? "") ? Number(query.ditolak) : 0;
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
        {query.lampiran ? (
          <Notice tone="ok">
            {query.lampiran} lampiran ditambahkan dan digabung ke PDF surat.
            {jumlahDitolak > 0 ? ` ${jumlahDitolak} berkas ditolak karena tidak valid.` : ""}
          </Notice>
        ) : null}
        {query.hapusLampiran ? <Notice tone="ok">Lampiran dihapus dari surat.</Notice> : null}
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
                lampiran={teksLampiran(arsip.lampiran.length)}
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

            <section className="panel">
              <div className="panel-head">
                <h2 className="panel-title">Lampiran</h2>
                <span className="panel-meta">{arsip.lampiran.length} berkas</span>
              </div>
              {arsip.lampiran.length > 0 ? (
                <div className="list">
                  {arsip.lampiran.map((item) => (
                    <div key={item.id} className="lampiran-item">
                      <div className="row-between" style={{ alignItems: "flex-start", gap: 14 }}>
                        <div style={{ minWidth: 0 }}>
                          <div className="list-title" style={{ overflowWrap: "anywhere" }}>
                            {item.namaAsli}
                          </div>
                          <div className="row" style={{ gap: 6, flexWrap: "wrap", marginTop: 6 }}>
                            <span className="chip">{item.sumber ? "Surat arsip" : item.tipe}</span>
                            {item.sumber ? (
                              <span className="cell-sub">dari {item.sumber.nomorLengkap}</span>
                            ) : null}
                          </div>
                        </div>
                        <div className="row" style={{ gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
                          <a
                            className="btn btn-sm"
                            href={
                              item.sumber
                                ? `/api/surat/${item.sumber.id}/pdf`
                                : `/api/berkas/${item.path}`
                            }
                            target="_blank"
                            rel="noreferrer"
                          >
                            Buka
                          </a>
                          {pengguna.peran === "ADMIN" ? (
                            <form action={hapusLampiranSurat}>
                              <input type="hidden" name="id" value={item.id} />
                              <button className="btn btn-sm btn-ghost" type="submit">
                                Hapus
                              </button>
                            </form>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}
              <form action={unggahLampiranSurat} className="panel-body stack-sm">
                <input type="hidden" name="suratId" value={arsip.id} />
                <div className="dropzone">
                  <Upload size={20} strokeWidth={1.5} aria-hidden />
                  <div>
                    <div className="dropzone-title">Pilih PDF atau gambar</div>
                    <p className="hint">Lampiran digabung ke PDF surat sesudah halaman surat.</p>
                  </div>
                  <input
                    className="file-input"
                    type="file"
                    name="lampiran"
                    accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
                    multiple
                  />
                </div>
                {suratLain.length > 0 ? (
                  <div className="field">
                    <label className="label" htmlFor="lampiranSurat">
                      Lampirkan surat yang sudah ada (opsional)
                    </label>
                    <select className="select" id="lampiranSurat" name="lampiranSurat" multiple size={4}>
                      {suratLain.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.nomorLengkap} · {s.perihal}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
                <p className="hint">
                  Maksimal 10 berkas sekali unggah. PDF 15 MB, gambar 2 MB, total 50 MB.
                </p>
                <button className="btn btn-sm btn-primary" type="submit">
                  Tambah lampiran
                </button>
              </form>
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
