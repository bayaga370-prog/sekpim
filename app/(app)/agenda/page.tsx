import Link from "next/link";
import { Calendar, FileDown, Paperclip, Search, Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { Notice } from "@/components/Notice";
import { Empty } from "@/components/Empty";
import { formatJam, namaBulan } from "@/lib/format";
import {
  parseFilterAgenda,
  queryEksporAgenda,
  whereAgendaPimpinan,
  whereLampiranAgenda,
} from "@/lib/agendaFilter";
import { hapusAgenda, tambahAgenda } from "@/lib/actions";
import { wajibMasuk } from "@/lib/auth";
import { pesanQuery } from "@/lib/security";
import { KATEGORI_LAMPIRAN, labelKategori } from "@/lib/kategori";

export const dynamic = "force-dynamic";

function cuplikan(teks: string | null, q: string): string {
  if (!teks) return "";
  const rapi = teks.replace(/\s+/g, " ").trim();
  if (!rapi) return "";
  if (!q) return rapi.length > 150 ? `${rapi.slice(0, 150)}...` : rapi;
  const indeks = rapi.toLowerCase().indexOf(q.toLowerCase());
  if (indeks < 0) return rapi.length > 150 ? `${rapi.slice(0, 150)}...` : rapi;
  const mulai = Math.max(0, indeks - 55);
  const akhir = Math.min(rapi.length, indeks + q.length + 110);
  return `${mulai > 0 ? "..." : ""}${rapi.slice(mulai, akhir)}${akhir < rapi.length ? "..." : ""}`;
}

export default async function AgendaPage({
  searchParams,
}: {
  searchParams: Promise<{
    simpan?: string;
    hapus?: string;
    galat?: string;
    q?: string;
    kategori?: string;
    tahun?: string;
    pimpinan?: string;
  }>;
}) {
  const pengguna = await wajibMasuk();
  const params = await searchParams;
  const filter = parseFilterAgenda(params);
  const { q, kategori: kategoriFilter, tahun: tahunFilter, pimpinan: pimpinanFilter, adaFilter, adaFilterLampiran } = filter;
  const lampiranWhere = whereLampiranAgenda(filter);

  const [agenda, opsi] = await Promise.all([
    db.agendaPimpinan.findMany({
      where: whereAgendaPimpinan(filter),
      orderBy: { tanggalJam: "asc" },
      include: {
        lampiran: {
          where: adaFilterLampiran ? lampiranWhere : undefined,
          orderBy: { createdAt: "desc" },
        },
      },
    }),
    db.agendaPimpinan.findMany({ select: { tanggalJam: true, pimpinan: true } }),
  ]);

  const tahunTersedia = Array.from(new Set(opsi.map((o) => new Date(o.tanggalJam).getFullYear()))).sort(
    (a, b) => b - a,
  );
  const pimpinanTersedia = Array.from(
    new Set(opsi.map((o) => o.pimpinan?.trim()).filter((nilai): nilai is string => Boolean(nilai))),
  ).sort((a, b) => a.localeCompare(b, "id"));
  const eksporQuery = queryEksporAgenda(filter);

  return (
    <>
      <PageHeader
        title="Agenda pimpinan"
        sub="Jadwal kegiatan pimpinan dan lampiran dokumennya."
        actions={
          <Link className="btn btn-primary" href="#tambah">
            Tambah agenda
          </Link>
        }
      />

      <div className="content">
        {params.simpan ? <Notice tone="ok">Agenda disimpan.</Notice> : null}
        {params.hapus ? <Notice tone="ok">Agenda dihapus.</Notice> : null}
        {params.galat ? <Notice tone="seal">{pesanQuery(params.galat)}</Notice> : null}

        <section className="panel" id="tambah">
          <details className="disclosure">
            <summary style={{ padding: "15px 20px", fontSize: 14, fontWeight: 600, color: "var(--ink)", width: "100%" }}>
              Tambah agenda
            </summary>
            <div className="panel-body" style={{ paddingTop: 6 }}>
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
                    <input className="input" id="tempat" name="tempat" required maxLength={200} />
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
                    maxLength={1000}
                  />
                </div>
                <div className="form-grid">
                  <div className="field">
                    <label className="label" htmlFor="penanggungJawab">
                      Penanggung jawab
                    </label>
                    <input
                      className="input"
                      id="penanggungJawab"
                      name="penanggungJawab"
                      required
                      maxLength={120}
                    />
                  </div>
                  <div className="field">
                    <label className="label" htmlFor="pimpinan">
                      Pimpinan yang menghadiri
                    </label>
                    <input
                      className="input"
                      id="pimpinan"
                      name="pimpinan"
                      maxLength={120}
                      placeholder="Opsional, contoh: Ketua Yayasan"
                    />
                  </div>
                </div>
                <div className="row-between">
                  <p className="hint" style={{ maxWidth: "42ch" }}>
                    Lampiran diunggah dari halaman detail agenda.
                  </p>
                  <button className="btn btn-primary" type="submit">
                    Simpan
                  </button>
                </div>
              </form>
            </div>
          </details>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div className="row" style={{ gap: 12 }}>
              <h2 className="panel-title">Daftar agenda</h2>
              <span className="panel-meta">
                {agenda.length} agenda{adaFilter ? " cocok" : ""}
              </span>
            </div>
            {agenda.length > 0 ? (
              <Link className="btn btn-sm" href={`/api/agenda/pdf${eksporQuery ? `?${eksporQuery}` : ""}`}>
                <FileDown size={16} strokeWidth={1.5} aria-hidden />
                Ekspor PDF
              </Link>
            ) : null}
          </div>

          <form
            className="panel-body row"
            action="/agenda"
            method="get"
            style={{ flexWrap: "wrap", alignItems: "flex-end", borderBottom: "1px solid var(--line)", gap: 8 }}
          >
            <div className="field" style={{ flex: "1 1 260px" }}>
              <label className="label" htmlFor="q">
                Cari isi dokumen
              </label>
              <div style={{ position: "relative" }}>
                <Search
                  size={16}
                  strokeWidth={1.5}
                  aria-hidden
                  style={{ position: "absolute", left: 11, top: 10, color: "var(--ink-3)" }}
                />
                <input
                  className="input"
                  id="q"
                  name="q"
                  defaultValue={q}
                  maxLength={100}
                  placeholder="Kata kunci di teks lampiran atau nama berkas"
                  style={{ paddingLeft: 34 }}
                />
              </div>
            </div>
            <div className="field" style={{ width: 160 }}>
              <label className="label" htmlFor="kategori">
                Kategori
              </label>
              <select className="select" id="kategori" name="kategori" defaultValue={kategoriFilter}>
                <option value="">Semua kategori</option>
                {KATEGORI_LAMPIRAN.map((k) => (
                  <option key={k.kode} value={k.kode}>
                    {k.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="field" style={{ width: 118 }}>
              <label className="label" htmlFor="tahun">
                Tahun
              </label>
              <select className="select" id="tahun" name="tahun" defaultValue={tahunFilter ?? ""}>
                <option value="">Semua tahun</option>
                {tahunTersedia.map((tahun) => (
                  <option key={tahun} value={tahun}>
                    {tahun}
                  </option>
                ))}
              </select>
            </div>
            <div className="field" style={{ width: 190 }}>
              <label className="label" htmlFor="pimpinan">
                Pimpinan yang menghadiri
              </label>
              <select className="select" id="pimpinan" name="pimpinan" defaultValue={pimpinanFilter}>
                <option value="">Semua pimpinan</option>
                {pimpinanTersedia.map((nama) => (
                  <option key={nama} value={nama}>
                    {nama}
                  </option>
                ))}
              </select>
            </div>
            <div className="row" style={{ gap: 4 }}>
              <button className="btn" type="submit">
                Cari
              </button>
              {adaFilter ? (
                <Link className="btn btn-ghost" href="/agenda">
                  Reset
                </Link>
              ) : null}
            </div>
          </form>

          {agenda.length === 0 ? (
            <Empty icon={Calendar} title={adaFilter ? "Tidak ada agenda yang cocok" : "Belum ada agenda"}>
              {adaFilter
                ? "Ubah kata kunci atau filter untuk melihat agenda lain."
                : "Tambahkan agenda pimpinan pertama."}
            </Empty>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th style={{ width: 92 }}>Tanggal</th>
                    <th>Keterangan acara</th>
                    <th>Tempat</th>
                    <th>Pimpinan</th>
                    <th>Lampiran</th>
                    <th style={{ width: 150 }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {agenda.map((a) => {
                    const d = new Date(a.tanggalJam);
                    return (
                      <tr key={a.id}>
                        <td className="rail-cell">
                          <div className="rail-date">
                            <span className="rail-day">{d.getDate()}</span>
                            <span className="rail-meta">
                              {namaBulan(d.getMonth()).slice(0, 3)} {d.getFullYear()}
                            </span>
                            <span className="rail-time">{formatJam(d)}</span>
                          </div>
                        </td>
                        <td>
                          <div className="cell-title">{a.keteranganAcara}</div>
                          {adaFilterLampiran && a.lampiran.length > 0 ? (
                            <div className="stack-sm" style={{ gap: 6, marginTop: 8 }}>
                              {a.lampiran.slice(0, 3).map((lampiran) => (
                                <div key={lampiran.id} className="cell-sub">
                                  <span className="chip">{labelKategori(lampiran.kategori)}</span>{" "}
                                  {lampiran.namaAsli}
                                  {cuplikan(lampiran.isiTeks, q) ? (
                                    <div className="hint" style={{ overflowWrap: "anywhere" }}>
                                      {cuplikan(lampiran.isiTeks, q)}
                                    </div>
                                  ) : null}
                                </div>
                              ))}
                              {a.lampiran.length > 3 ? (
                                <div className="cell-sub">+{a.lampiran.length - 3} lampiran lain</div>
                              ) : null}
                            </div>
                          ) : null}
                        </td>
                        <td className="secondary">{a.tempat}</td>
                        <td className="secondary">{a.pimpinan ?? <span className="muted">-</span>}</td>
                        <td>
                          {a.lampiran.length === 0 ? (
                            <span className="muted">-</span>
                          ) : (
                            <div className="stack-sm" style={{ gap: 4 }}>
                              <span className="chip">
                                <Paperclip size={14} strokeWidth={1.5} aria-hidden />
                                {a.lampiran.length} berkas
                              </span>
                              <span className="cell-sub">
                                {Array.from(new Set(a.lampiran.map((l) => labelKategori(l.kategori)))).join(", ")}
                              </span>
                            </div>
                          )}
                        </td>
                        <td>
                          <div className="row" style={{ gap: 4 }}>
                            <Link className="btn btn-sm" href={`/agenda/${a.id}`}>
                              Detail
                            </Link>
                            {pengguna.peran === "ADMIN" ? (
                              <form action={hapusAgenda}>
                                <input type="hidden" name="id" value={a.id} />
                                <button className="btn btn-sm btn-ghost" type="submit" title="Hapus" aria-label="Hapus agenda">
                                  <Trash2 size={16} strokeWidth={1.5} aria-hidden />
                                </button>
                              </form>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
