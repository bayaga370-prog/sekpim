import Link from "next/link";
import { Calendar, Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { Notice } from "@/components/Notice";
import { Empty } from "@/components/Empty";
import { formatTanggal } from "@/lib/format";
import { tambahAgenda, hapusAgenda } from "@/lib/actions";
import { wajibMasuk } from "@/lib/auth";

export const dynamic = "force-dynamic";

function formatJam(tanggal: Date): string {
  const d = new Date(tanggal);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export default async function AgendaPage({
  searchParams,
}: {
  searchParams: Promise<{ simpan?: string; hapus?: string; galat?: string }>;
}) {
  const pengguna = await wajibMasuk();
  const params = await searchParams;
  const agenda = await db.agendaPimpinan.findMany({ orderBy: { tanggalJam: "asc" } });

  return (
    <>
      <PageHeader
        eyebrow="Modul 8"
        title="Agenda pimpinan"
        sub="Jadwal kegiatan pimpinan: tanggal-jam, keterangan, tempat, dan penanggung jawab."
        actions={
          <Link className="btn btn-primary" href="#tambah">
            Tambah agenda
          </Link>
        }
      />

      <div className="content">
        {params.simpan ? <Notice tone="ok">Agenda disimpan.</Notice> : null}
        {params.hapus ? <Notice tone="ok">Agenda dihapus.</Notice> : null}
        {params.galat ? <Notice tone="seal">{params.galat.slice(0, 300)}</Notice> : null}

        <section className="panel" id="tambah">
          <div className="panel-head">
            <h2 className="panel-title">Tambah agenda</h2>
          </div>
          <div className="panel-body">
            <form action={tambahAgenda} className="stack">
              <div className="form-grid">
                <div className="field">
                  <label className="label" htmlFor="tanggalJam">
                    Tanggal & jam
                  </label>
                  <input
                    className="input"
                    id="tanggalJam"
                    name="tanggalJam"
                    type="datetime-local"
                    required
                  />
                </div>
                <div className="field">
                  <label className="label" htmlFor="tempat">
                    Tempat
                  </label>
                  <input className="input" id="tempat" name="tempat" required />
                </div>
              </div>
              <div className="field">
                <label className="label" htmlFor="keteranganAcara">
                  Keterangan acara
                </label>
                <textarea
                  className="textarea"
                  id="keteranganAcara"
                  name="keteranganAcara"
                  rows={3}
                  required
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="penanggungJawab">
                  Penanggung jawab
                </label>
                <input className="input" id="penanggungJawab" name="penanggungJawab" required />
              </div>
              <div className="row-between">
                <p className="hint" style={{ maxWidth: "34ch" }}>
                  Agenda tercatat di buku agenda pimpinan.
                </p>
                <button className="btn btn-primary" type="submit">
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <h2 className="panel-title">Daftar agenda</h2>
            <span className="panel-meta">{agenda.length} agenda</span>
          </div>
          {agenda.length === 0 ? (
            <Empty icon={Calendar} title="Belum ada agenda">
              Tambahkan agenda pimpinan pertama.
            </Empty>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Tanggal & jam</th>
                    <th>Keterangan acara</th>
                    <th>Tempat</th>
                    <th>Penanggung jawab</th>
                    <th style={{ width: 80 }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {agenda.map((a) => (
                    <tr key={a.id}>
                      <td className="num muted" style={{ whiteSpace: "nowrap" }}>
                        {formatTanggal(a.tanggalJam)}, {formatJam(a.tanggalJam)}
                      </td>
                      <td>
                        <div className="cell-title">{a.keteranganAcara}</div>
                      </td>
                      <td className="secondary">{a.tempat}</td>
                      <td className="secondary">{a.penanggungJawab}</td>
                      <td>
                        {pengguna.peran === "ADMIN" ? (
                          <form action={hapusAgenda}>
                            <input type="hidden" name="id" value={a.id} />
                            <button
                              className="btn btn-sm btn-ghost"
                              type="submit"
                              title="Hapus"
                            >
                              <Trash2 size={14} strokeWidth={1.5} aria-hidden />
                            </button>
                          </form>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
