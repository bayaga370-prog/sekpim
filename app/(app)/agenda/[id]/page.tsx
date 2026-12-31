import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FileDown, Upload } from "lucide-react";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { Notice } from "@/components/Notice";
import { LampiranAgenda, type LampiranAgendaItem } from "@/components/LampiranAgenda";
import { formatJam, formatTanggal } from "@/lib/format";
import { unggahLampiranAgenda } from "@/lib/actions";
import { wajibMasuk } from "@/lib/auth";
import { idPositif, pesanQuery } from "@/lib/security";
import { KATEGORI_LAMPIRAN } from "@/lib/kategori";

export const dynamic = "force-dynamic";

export default async function DetailAgendaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    lampiran?: string;
    ditolak?: string;
    hapusLampiran?: string;
    kategori?: string;
    galat?: string;
  }>;
}) {
  const pengguna = await wajibMasuk();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const nomorId = idPositif(id);
  if (!nomorId) notFound();

  const agenda = await db.agendaPimpinan.findUnique({
    where: { id: nomorId },
    include: { lampiran: { orderBy: { createdAt: "desc" } } },
  });
  if (!agenda) notFound();

  const jumlahDitolak = /^\d{1,3}$/.test(query.ditolak ?? "") ? Number(query.ditolak) : 0;

  const items: LampiranAgendaItem[] = agenda.lampiran.map((lampiran) => ({
    id: lampiran.id,
    namaAsli: lampiran.namaAsli,
    path: lampiran.path,
    tipe: lampiran.tipe,
    kategori: lampiran.kategori,
    ukuran: lampiran.ukuran,
    tanggal: formatTanggal(lampiran.createdAt),
    cuplikan: lampiran.isiTeks
      ? lampiran.isiTeks.replace(/\s+/g, " ").trim().slice(0, 220) || null
      : null,
  }));

  return (
    <>
      <PageHeader
        eyebrow={`Agenda pimpinan · ${formatTanggal(agenda.tanggalJam)}, ${formatJam(agenda.tanggalJam)}`}
        title={agenda.keteranganAcara}
        sub={`${agenda.tempat}${agenda.pimpinan ? ` · ${agenda.pimpinan}` : ""}`}
        actions={
          <>
            <Link className="btn btn-primary" href={`/api/agenda/${agenda.id}/pdf`}>
              <FileDown size={16} strokeWidth={1.5} aria-hidden />
              Ekspor PDF
            </Link>
            <Link className="btn" href="/agenda">
              <ArrowLeft size={16} strokeWidth={1.5} aria-hidden />
              Daftar agenda
            </Link>
          </>
        }
      />

      <div className="content">
        {query.lampiran ? (
          <Notice tone="ok">
            {query.lampiran} lampiran disimpan.
            {jumlahDitolak > 0 ? ` ${jumlahDitolak} berkas ditolak karena tidak valid.` : ""}
          </Notice>
        ) : null}
        {query.hapusLampiran ? <Notice tone="ok">Lampiran dihapus.</Notice> : null}
        {query.kategori ? <Notice tone="ok">Kategori lampiran diperbarui.</Notice> : null}
        {query.galat ? <Notice tone="seal">{pesanQuery(query.galat)}</Notice> : null}

        <div className="grid-2">
          <section className="panel">
            <div className="panel-head">
              <h2 className="panel-title">Data agenda</h2>
            </div>
            <div className="panel-body">
              <dl className="meta-list">
                <dt>Tanggal & jam</dt>
                <dd>
                  {formatTanggal(agenda.tanggalJam)}, {formatJam(agenda.tanggalJam)}
                </dd>
                <dt>Tempat</dt>
                <dd>{agenda.tempat}</dd>
                <dt>Pimpinan</dt>
                <dd>{agenda.pimpinan ?? <span className="muted">Belum diisi</span>}</dd>
                <dt>Penanggung jawab</dt>
                <dd>{agenda.penanggungJawab}</dd>
                <dt>Keterangan</dt>
                <dd style={{ whiteSpace: "pre-line" }}>{agenda.keteranganAcara}</dd>
              </dl>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2 className="panel-title">Unggah lampiran</h2>
              <span className="panel-meta">Multi-dokumen</span>
            </div>
            <form action={unggahLampiranAgenda} className="panel-body stack-sm">
              <input type="hidden" name="agendaId" value={agenda.id} />
              <div className="field">
                <label className="label" htmlFor="kategori">
                  Kategori dokumen
                </label>
                <select className="select" id="kategori" name="kategori" defaultValue="UNDANGAN">
                  {KATEGORI_LAMPIRAN.map((k) => (
                    <option key={k.kode} value={k.kode}>
                      {k.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="dropzone">
                <Upload size={20} strokeWidth={1.5} aria-hidden />
                <div>
                  <div className="dropzone-title">Pilih PDF, DOCX, atau foto</div>
                  <p className="hint">
                    PDF, DOCX, dan gambar otomatis diindeks teksnya.
                  </p>
                </div>
                <input
                  className="file-input"
                  type="file"
                  name="berkas"
                  accept=".pdf,.docx,.png,.jpg,.jpeg,.webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/png,image/jpeg,image/webp"
                  multiple
                  required
                />
              </div>
              <p className="hint">
                Maksimal 10 berkas sekali unggah. PDF/DOCX 15 MB, gambar 2 MB, total 50 MB. OCR untuk
                PDF pindai atau foto bisa memerlukan waktu.
              </p>
              <button className="btn btn-sm btn-primary" type="submit">
                Unggah lampiran
              </button>
            </form>
          </section>
        </div>

        <section className="panel">
          <div className="panel-head">
            <h2 className="panel-title">Lampiran dokumen</h2>
            <span className="panel-meta">
              {agenda.lampiran.length} berkas ·{" "}
              {agenda.lampiran.filter((l) => Boolean(l.isiTeks)).length} terindeks
            </span>
          </div>
          <LampiranAgenda items={items} bolehHapus={pengguna.peran === "ADMIN"} />
        </section>
      </div>
    </>
  );
}
