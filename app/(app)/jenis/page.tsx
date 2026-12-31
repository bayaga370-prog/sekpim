import Link from "next/link";
import { FileStack, PenLine, Plus } from "lucide-react";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { Notice } from "@/components/Notice";
import { Empty } from "@/components/Empty";
import { formatTanggalPendek } from "@/lib/format";
import { ekstrakVariabel } from "@/lib/template";
import { simpanJenisSurat, tambahJenisSurat } from "@/lib/actions";
import { wajibMasuk } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function JenisPage({
  searchParams,
}: {
  searchParams: Promise<{ simpan?: string; galat?: string }>;
}) {
  await wajibMasuk(["ADMIN"]);
  const params = await searchParams;
  const [jenis, kops, ttids, jumlah] = await Promise.all([
    db.masterJenisSurat.findMany({
      orderBy: { namaJenis: "asc" },
      include: { kop: true, ttd: true },
    }),
    db.masterKop.findMany({ orderBy: [{ isDefault: "desc" }, { id: "asc" }] }),
    db.masterTtd.findMany({ orderBy: { id: "asc" } }),
    db.arsipSuratKeluar.groupBy({ by: ["jenisSuratId"], _count: { jenisSuratId: true } }),
  ]);

  const hitung = new Map(jumlah.map((baris) => [baris.jenisSuratId, baris._count.jenisSuratId]));

  return (
    <>
      <PageHeader
        eyebrow="Modul 2"
        title="Jenis surat & acuan"
        sub="Satu baris konfigurasi per jenis. Teks surat terakhir menjadi acuan otomatis untuk surat berikutnya."
        actions={
          <Link className="btn btn-primary" href="/surat/baru">
            <PenLine size={15} strokeWidth={1.5} aria-hidden />
            Buat surat
          </Link>
        }
      />

      <div className="content">
        {params.simpan ? <Notice tone="ok">Perubahan jenis surat disimpan.</Notice> : null}
        {params.galat ? <Notice tone="seal">{params.galat.slice(0, 300)}</Notice> : null}

        <Notice tone="info">
          <strong>Rolling base.</strong> Saat surat terbit, teks badan surat itu menimpa acuan jenisnya. Nilai
          yang Anda isi dikembalikan menjadi penanda, misalnya {"{{tanggal_kegiatan}}"}, agar surat berikutnya
          tetap punya isian.
        </Notice>

        {jenis.length === 0 ? (
          <section className="panel">
            <Empty icon={FileStack} title="Belum ada jenis surat">
              Tambahkan jenis pertama di formulir bawah, atau unggah PDF lama di inisiasi arsip.
            </Empty>
          </section>
        ) : (
          <div className="grid-3">
            {jenis.map((item) => {
              const variabel = ekstrakVariabel(item.latestBaseText);
              return (
                <article className="panel" key={item.id}>
                  <div className="panel-head">
                    <div style={{ minWidth: 0 }}>
                      <h2 className="panel-title">{item.namaJenis}</h2>
                      <p className="panel-meta">
                        <span className="mono">{item.kodeSurat}</span> · {hitung.get(item.id) ?? 0} surat · acuan{" "}
                        {formatTanggalPendek(item.updatedAt)}
                      </p>
                    </div>
                    <Link className="btn btn-sm" href={`/surat/baru?jenis=${item.id}`}>
                      Buat
                    </Link>
                  </div>
                  <div className="panel-body stack-sm">
                    <div className="row" style={{ flexWrap: "wrap", gap: 6 }}>
                      <span className="chip">Kop: {item.kop?.namaUnit ?? "belum diatur"}</span>
                      <span className="chip">TTD: {item.ttd?.namaPejabat ?? "belum diatur"}</span>
                    </div>
                    <pre className="template-preview clamped">{item.latestBaseText}</pre>
                    <div className="row" style={{ flexWrap: "wrap", gap: 4 }}>
                      {variabel.length === 0 ? (
                        <span className="hint">Tanpa variabel</span>
                      ) : (
                        variabel.slice(0, 6).map((v) => (
                          <span className="chip mono" key={v.key}>
                            {v.key}
                          </span>
                        ))
                      )}
                    </div>
                    <details className="disclosure">
                      <summary>Ubah acuan & default</summary>
                      <form action={simpanJenisSurat} className="stack-sm" style={{ paddingBottom: 8 }}>
                        <input type="hidden" name="id" value={item.id} />
                        <div className="field">
                          <label className="label" htmlFor={`nama-${item.id}`}>
                            Nama jenis
                          </label>
                          <input
                            className="input"
                            id={`nama-${item.id}`}
                            name="namaJenis"
                            defaultValue={item.namaJenis}
                            required
                          />
                        </div>
                        <div className="field">
                          <label className="label" htmlFor={`kode-${item.id}`}>
                            Kode surat
                          </label>
                          <input
                            className="input mono"
                            id={`kode-${item.id}`}
                            name="kodeSurat"
                            defaultValue={item.kodeSurat}
                            required
                          />
                        </div>
                        <div className="form-grid">
                          <div className="field">
                            <label className="label" htmlFor={`kop-${item.id}`}>
                              Kop bawaan
                            </label>
                            <select
                              className="select"
                              id={`kop-${item.id}`}
                              name="defaultKopId"
                              defaultValue={item.defaultKopId ?? ""}
                            >
                              <option value="">Tidak diatur</option>
                              {kops.map((k) => (
                                <option key={k.id} value={k.id}>
                                  {k.namaUnit}
                                  {k.isDefault ? " (Default)" : ""}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="field">
                            <label className="label" htmlFor={`ttd-${item.id}`}>
                              Penandatangan bawaan
                            </label>
                            <select
                              className="select"
                              id={`ttd-${item.id}`}
                              name="defaultTtdId"
                              defaultValue={item.defaultTtdId ?? ""}
                            >
                              <option value="">Tidak diatur</option>
                              {ttids.map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.namaPejabat}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                        <div className="field">
                          <label className="label" htmlFor={`acuan-${item.id}`}>
                            Acuan teks (latest base)
                          </label>
                          <textarea
                            className="textarea mono"
                            id={`acuan-${item.id}`}
                            name="latestBaseText"
                            rows={10}
                            defaultValue={item.latestBaseText}
                            style={{ fontSize: 12.5, lineHeight: 1.6 }}
                          />
                          <p className="hint">Tulis penanda variabel seperti {"{{tujuan}}"} untuk diisi saat drafting.</p>
                        </div>
                        <button className="btn btn-sm btn-primary" type="submit">
                          Simpan perubahan
                        </button>
                      </form>
                    </details>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <section className="panel">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">Tambah jenis surat</h2>
              <p className="panel-meta">Dipakai untuk surat yang belum punya kategori</p>
            </div>
            <Plus size={16} strokeWidth={1.5} aria-hidden />
          </div>
          <form action={tambahJenisSurat} className="panel-body stack">
            <div className="form-grid">
              <div className="field">
                <label className="label" htmlFor="namaJenis">
                  Nama jenis
                </label>
                <input className="input" id="namaJenis" name="namaJenis" placeholder="Contoh: Surat Keterangan" required />
              </div>
              <div className="field">
                <label className="label" htmlFor="kodeSurat">
                  Kode surat
                </label>
                <input className="input mono" id="kodeSurat" name="kodeSurat" placeholder="Contoh: SK" />
              </div>
              <div className="field">
                <label className="label" htmlFor="defaultKopId">
                  Kop bawaan
                </label>
                <select className="select" id="defaultKopId" name="defaultKopId">
                  <option value="">Tidak diatur</option>
                  {kops.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.namaUnit}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label className="label" htmlFor="defaultTtdId">
                  Penandatangan bawaan
                </label>
                <select className="select" id="defaultTtdId" name="defaultTtdId">
                  <option value="">Tidak diatur</option>
                  {ttids.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.namaPejabat} - {t.jabatan}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="field">
              <label className="label" htmlFor="latestBaseText">
                Acuan teks awal
              </label>
              <textarea
                className="textarea mono"
                id="latestBaseText"
                name="latestBaseText"
                rows={6}
                defaultValue={"Dengan hormat,\n\n{{isi}}\n\nDemikian surat ini kami sampaikan. Atas perhatiannya kami ucapkan terima kasih.\n\nHormat kami,"}
                style={{ fontSize: 12.5, lineHeight: 1.6 }}
              />
            </div>
            <div className="row-between">
              <p className="hint">Kosongkan acuan untuk memakai kerangka bawaan.</p>
              <button className="btn btn-primary" type="submit">
                Tambah jenis
              </button>
            </div>
          </form>
        </section>
      </div>
    </>
  );
}
