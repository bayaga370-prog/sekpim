import Link from "next/link";
import { FileSearch, Inbox, Upload } from "lucide-react";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { Notice } from "@/components/Notice";
import { Empty } from "@/components/Empty";
import { formatTanggal, formatTanggalPendek, toDateInput } from "@/lib/format";
import { STATUS_MASUK, AMBANG_KEYAKINAN } from "@/lib/config";
import { tinjauSuratMasuk, unggahArsip } from "@/lib/actions";

export const dynamic = "force-dynamic";

export default async function InisiasiPage({
  searchParams,
}: {
  searchParams: Promise<{
    selesai?: string;
    masuk?: string;
    keluar?: string;
    tinjau?: string;
    dilewati?: string;
    ocr?: string;
    galat?: string;
    simpan?: string;
  }>;
}) {
  const params = await searchParams;
  const [jenis, perluTinjau, terbaru, jumlahJenis] = await Promise.all([
    db.masterJenisSurat.findMany({ orderBy: { namaJenis: "asc" } }),
    db.arsipSuratMasuk.findMany({
      where: { status: "PERLU_TINJAU" },
      orderBy: { tanggalAsal: "desc" },
      include: { jenis: true },
      take: 8,
    }),
    db.arsipSuratMasuk.findMany({
      orderBy: { createdAt: "desc" },
      take: 8,
      include: { jenis: true },
    }),
    db.masterJenisSurat.count(),
  ]);

  return (
    <>
      <PageHeader
        eyebrow="Modul 1"
        title="Inisiasi arsip"
        sub="Unggah PDF surat lama sekaligus. Sistem membaca arah, jenis, nomor, tanggal, dan pengirim, lalu menyimpan polanya sebagai acuan."
        actions={
          <Link className="btn" href="/arsip?tab=masuk">
            <Inbox size={15} strokeWidth={1.5} aria-hidden />
            Surat masuk
          </Link>
        }
      />

      <div className="content">
        {params.selesai ? (
          <Notice tone="ok">
            {params.masuk ?? 0} surat masuk, {params.keluar ?? 0} surat keluar, {params.tinjau ?? 0} masuk daftar
            tinjauan, {params.dilewati ?? 0} dilewati (duplikat atau berkas ditolak).
            {params.ocr ? ` ${params.ocr} PDF hasil pindai dibaca dengan OCR.` : ""}
          </Notice>
        ) : null}
        {params.simpan === "tinjau" ? <Notice tone="ok">Tinjauan surat masuk disimpan.</Notice> : null}
        {params.galat ? <Notice tone="seal">{decodeURIComponent(params.galat)}</Notice> : null}

        <div className="grid-2">
          <div className="stack">
            <section className="panel">
              <div className="panel-head">
                <div>
                  <h2 className="panel-title">Unggah PDF</h2>
                  <p className="panel-meta">Bisa banyak berkas dalam satu proses</p>
                </div>
              </div>
              <form action={unggahArsip} className="panel-body stack">
                <div className="dropzone">
                  <Upload size={20} strokeWidth={1.5} aria-hidden />
                  <div>
                    <div className="dropzone-title">Pilih PDF surat lama</div>
                    <p className="hint">
                      Surat masuk, surat keluar, atau campuran. Arah dan jenis dideteksi otomatis.
                    </p>
                  </div>
                  <input
                    className="file-input"
                    type="file"
                    name="berkas"
                    accept="application/pdf"
                    multiple
                    required
                  />
                </div>

                <div className="form-grid">
                  <div className="field">
                    <label className="label" htmlFor="arah">
                      Arah surat
                    </label>
                    <select className="select" id="arah" name="arah" defaultValue="OTOMATIS">
                      <option value="OTOMATIS">Deteksi otomatis</option>
                      <option value="SURAT_MASUK">Semua surat masuk</option>
                      <option value="SURAT_KELUAR">Semua surat keluar</option>
                    </select>
                  </div>
                  <div className="field">
                    <span className="label">Sumber teks</span>
                    <p className="hint" style={{ paddingTop: 8 }}>
                      PDF teks dibaca langsung. PDF pindai ditandai perlu tinjau.
                    </p>
                  </div>
                </div>

                <div className="row-between">
                  <p className="hint" style={{ maxWidth: "42ch" }}>
                    Berkas asli disimpan dan bisa dibuka dari buku agenda.
                  </p>
                  <button className="btn btn-primary" type="submit">
                    Proses arsip
                  </button>
                </div>
              </form>
            </section>

            <section className="panel">
              <div className="panel-head">
                <h2 className="panel-title">Arsip masuk terakhir</h2>
                <Link className="btn btn-sm btn-ghost" href="/arsip?tab=masuk">
                  Semua
                </Link>
              </div>
              {terbaru.length === 0 ? (
                <Empty icon={Inbox} title="Belum ada surat masuk">
                  Unggah PDF pertama untuk mengisi arsip.
                </Empty>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Perihal</th>
                        <th>Pengirim</th>
                        <th>Jenis</th>
                        <th>Tanggal</th>
                        <th>Status</th>
                        <th>Berkas</th>
                      </tr>
                    </thead>
                    <tbody>
                      {terbaru.map((surat) => (
                        <tr key={surat.id}>
                          <td>
                            <div className="cell-title">{surat.perihal}</div>
                            <div className="cell-sub mono">{surat.nomorAsal}</div>
                          </td>
                          <td className="secondary">{surat.pengirim}</td>
                          <td>{surat.jenis ? <span className="chip">{surat.jenis.namaJenis}</span> : "-"}</td>
                          <td className="muted num" style={{ whiteSpace: "nowrap" }}>
                            {formatTanggalPendek(surat.tanggalAsal)}
                          </td>
                          <td>
                            <span
                              className="status"
                              data-tone={
                                surat.status === "SUDAH_DIBALAS"
                                  ? "ok"
                                  : surat.status === "PERLU_TINJAU"
                                    ? "warn"
                                    : "seal"
                              }
                            >
                              {STATUS_MASUK[surat.status]}
                            </span>
                          </td>
                          <td>
                            {surat.pdfPath ? (
                              <a
                                className="cell-title"
                                href={`/api/berkas/${surat.pdfPath}`}
                                target="_blank"
                                rel="noreferrer"
                              >
                                PDF
                              </a>
                            ) : (
                              <span className="muted">-</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="panel" id="tinjauan">
              <div className="panel-head">
                <div>
                  <h2 className="panel-title">Perlu tinjauan</h2>
                  <p className="panel-meta">
                    Keyakinan klasifikasi di bawah {Math.round(AMBANG_KEYAKINAN * 100)} persen
                  </p>
                </div>
                <span className="panel-meta">{perluTinjau.length} surat</span>
              </div>
              <div className="panel-body stack">
                {perluTinjau.length === 0 ? (
                  <p className="hint">Tidak ada surat yang perlu ditinjau. Klasifikasi berjalan mulus.</p>
                ) : (
                  perluTinjau.map((surat) => (
                    <article className="review-card" id={`masuk-${surat.id}`} key={surat.id}>
                      <div className="row-between" style={{ alignItems: "flex-start" }}>
                        <div>
                          <div className="list-title">{surat.perihal}</div>
                          <div className="list-meta mono">
                            {surat.nomorAsal} · {formatTanggal(surat.tanggalAsal)} · {surat.pengirim}
                          </div>
                        </div>
                        <span className="status" data-tone="warn">
                          {Math.round((surat.confidence ?? 0) * 100)} persen
                        </span>
                      </div>
                      <form action={tinjauSuratMasuk} className="stack-sm" style={{ marginTop: 12 }}>
                        <input type="hidden" name="id" value={surat.id} />
                        <div className="form-grid">
                          <div className="field">
                            <label className="label" htmlFor={`nomor-${surat.id}`}>
                              Nomor asal
                            </label>
                            <input
                              className="input mono"
                              id={`nomor-${surat.id}`}
                              name="nomorAsal"
                              defaultValue={surat.nomorAsal}
                            />
                          </div>
                          <div className="field">
                            <label className="label" htmlFor={`tanggal-${surat.id}`}>
                              Tanggal surat
                            </label>
                            <input
                              className="input"
                              id={`tanggal-${surat.id}`}
                              name="tanggalAsal"
                              type="date"
                              defaultValue={toDateInput(surat.tanggalAsal)}
                            />
                          </div>
                          <div className="field">
                            <label className="label" htmlFor={`pengirim-${surat.id}`}>
                              Pengirim
                            </label>
                            <input
                              className="input"
                              id={`pengirim-${surat.id}`}
                              name="pengirim"
                              defaultValue={surat.pengirim}
                            />
                          </div>
                          <div className="field">
                            <label className="label" htmlFor={`perihal-${surat.id}`}>
                              Perihal
                            </label>
                            <input
                              className="input"
                              id={`perihal-${surat.id}`}
                              name="perihal"
                              defaultValue={surat.perihal}
                            />
                          </div>
                          <div className="field">
                            <label className="label" htmlFor={`jenis-${surat.id}`}>
                              Jenis surat
                            </label>
                            <select
                              className="select"
                              id={`jenis-${surat.id}`}
                              name="jenisSuratId"
                              defaultValue={surat.jenisSuratId ?? ""}
                            >
                              <option value="">Tanpa jenis</option>
                              {jenis.map((j) => (
                                <option key={j.id} value={j.id}>
                                  {j.namaJenis}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="field">
                            <label className="label" htmlFor={`status-${surat.id}`}>
                              Status
                            </label>
                            <select className="select" id={`status-${surat.id}`} name="status" defaultValue={surat.status}>
                              <option value="BELUM_DIBALAS">Belum dibalas</option>
                              <option value="PERLU_TINJAU">Perlu ditinjau</option>
                              <option value="SUDAH_DIBALAS">Sudah dibalas</option>
                            </select>
                          </div>
                        </div>
                        <div className="field">
                          <label className="label" htmlFor={`ringkasan-${surat.id}`}>
                            Ringkasan
                          </label>
                          <textarea
                            className="textarea"
                            id={`ringkasan-${surat.id}`}
                            name="ringkasan"
                            rows={2}
                            defaultValue={surat.ringkasanAi ?? ""}
                          />
                        </div>
                        <div className="row-between">
                          {surat.pdfPath ? (
                            <a
                              className="btn btn-sm btn-ghost"
                              href={`/api/berkas/${surat.pdfPath}`}
                              target="_blank"
                              rel="noreferrer"
                            >
                              Buka PDF asli
                            </a>
                          ) : (
                            <span />
                          )}
                          <button className="btn btn-sm" type="submit">
                            Simpan tinjauan
                          </button>
                        </div>
                      </form>
                    </article>
                  ))
                )}
              </div>
            </section>
          </div>

          <div className="stack">
            <section className="panel">
              <div className="panel-head">
                <h2 className="panel-title">Alur inisiasi</h2>
              </div>
              <div className="panel-body">
                <ol className="steps">
                  <li>
                    <strong>Unggah</strong>
                    <span>Pilih banyak PDF sekaligus, tanpa perlu menamai berkas.</span>
                  </li>
                  <li>
                    <strong>Ekstraksi teks</strong>
                    <span>PDF teks dibaca langsung; PDF pindai dibaca dengan OCR untuk mengambil nomor, tanggal, perihal, dan pengirim.</span>
                  </li>
                  <li>
                    <strong>Klasifikasi</strong>
                    <span>Arah dan jenis surat ditebak dari isi. Jenis baru dibuat bila belum ada.</span>
                  </li>
                  <li>
                    <strong>Acuan</strong>
                    <span>Surat keluar terbaru menjadi dasar teks untuk jenis yang sama.</span>
                  </li>
                </ol>
              </div>
            </section>

            <section className="panel">
              <div className="panel-head">
                <h2 className="panel-title">Kondisi arsip</h2>
              </div>
              <div className="panel-body stack-sm">
                <div className="row-between">
                  <span className="secondary">Jenis surat</span>
                  <span className="mono">{jumlahJenis}</span>
                </div>
                <div className="row-between">
                  <span className="secondary">Perlu tinjauan</span>
                  <span className="mono">{perluTinjau.length}</span>
                </div>
                <div className="divider" />
                <p className="hint">
                  PDF hasil pindai dibaca dengan OCR bahasa Indonesia. Hasil yang kurang yakin tetap masuk daftar
                  tinjauan agar nomor dan pengirim dicek sekali.
                </p>
                <Link className="btn btn-sm" href="/jenis">
                  <FileSearch size={14} strokeWidth={1.5} aria-hidden />
                  Periksa acuan jenis
                </Link>
              </div>
            </section>
          </div>
        </div>
      </div>
    </>
  );
}
