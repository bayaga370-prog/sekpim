import { PenTool, Stamp } from "lucide-react";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { Notice } from "@/components/Notice";
import { simpanKop, simpanTtd } from "@/lib/actions";
import { wajibMasuk } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function KopTtdPage({
  searchParams,
}: {
  searchParams: Promise<{ simpan?: string; galat?: string }>;
}) {
  await wajibMasuk(["ADMIN"]);
  const params = await searchParams;
  const [kops, ttids] = await Promise.all([
    db.masterKop.findMany({ orderBy: { id: "asc" } }),
    db.masterTtd.findMany({ orderBy: { id: "asc" } }),
  ]);

  return (
    <>
      <PageHeader
        eyebrow="Modul 5"
        title="Kop & tanda tangan"
        sub="Simpan variasi kop dan pejabat penandatangan. Pemetaan otomatis memasang keduanya sesuai jenis surat."
        actions={null}
      />

      <div className="content">
        {params.simpan === "kop" ? <Notice tone="ok">Kop surat disimpan.</Notice> : null}
        {params.simpan === "ttd" ? <Notice tone="ok">Data penandatangan disimpan.</Notice> : null}
        {params.galat ? <Notice tone="seal">{params.galat.slice(0, 300)}</Notice> : null}

        <section className="panel">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">Kop surat</h2>
              <p className="panel-meta">
                {kops.length} variasi. Kop default dipakai PDF agenda dan surat saat beberapa kop aktif. Tanpa
                gambar, kop dicetak dari teks dan garis ganda.
              </p>
            </div>
            <Stamp size={16} strokeWidth={1.5} aria-hidden />
          </div>
          <div className="panel-body">
            <div className="cols-2">
              {kops.map((kop) => (
                <article className="kop-item" key={kop.id}>
                  <div className="mini-kop">
                    {kop.gambarPath ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={`/api/berkas/${kop.gambarPath}`} alt={kop.namaUnit} style={{ maxWidth: "100%", maxHeight: 80 }} />
                    ) : (
                      <>
                        <div className="mini-kop-instansi">{kop.instansi}</div>
                        {kop.subInstansi ? <div className="mini-kop-unit">{kop.subInstansi}</div> : null}
                        <div className="mini-kop-alamat">
                          {[kop.alamat, kop.kontak].filter(Boolean).join("  |  ")}
                        </div>
                      </>
                    )}
                    <div className="mini-kop-rule" />
                  </div>
                  <div className="row-between" style={{ marginTop: 10 }}>
                    <div>
                      <div className="list-title">{kop.namaUnit}</div>
                      <div className="row" style={{ gap: 6, alignItems: "center" }}>
                        {kop.isDefault ? <span className="chip">Default</span> : null}
                        <div className="list-meta">{kop.isActive ? "Aktif" : "Nonaktif"}</div>
                      </div>
                    </div>
                  </div>
                  <details className="disclosure">
                    <summary>Ubah kop</summary>
                    <form action={simpanKop} className="stack-sm" style={{ paddingBottom: 6 }}>
                      <input type="hidden" name="id" value={kop.id} />
                      <div className="field">
                        <label className="label" htmlFor={`unit-${kop.id}`}>
                          Nama unit
                        </label>
                        <input className="input" id={`unit-${kop.id}`} name="namaUnit" defaultValue={kop.namaUnit} required />
                      </div>
                      <div className="field">
                        <label className="label" htmlFor={`instansi-${kop.id}`}>
                          Baris instansi
                        </label>
                        <input className="input" id={`instansi-${kop.id}`} name="instansi" defaultValue={kop.instansi} required />
                      </div>
                      <div className="field">
                        <label className="label" htmlFor={`sub-${kop.id}`}>
                          Baris unit (opsional)
                        </label>
                        <input className="input" id={`sub-${kop.id}`} name="subInstansi" defaultValue={kop.subInstansi ?? ""} />
                      </div>
                      <div className="field">
                        <label className="label" htmlFor={`alamat-${kop.id}`}>
                          Alamat
                        </label>
                        <input className="input" id={`alamat-${kop.id}`} name="alamat" defaultValue={kop.alamat ?? ""} />
                      </div>
                      <div className="field">
                        <label className="label" htmlFor={`kontak-${kop.id}`}>
                          Kontak
                        </label>
                        <input className="input" id={`kontak-${kop.id}`} name="kontak" defaultValue={kop.kontak ?? ""} />
                      </div>
                      <div className="field">
                        <label className="label" htmlFor={`gambar-${kop.id}`}>
                          Gambar kop (PNG/JPG, opsional)
                        </label>
                        <input className="file-input" id={`gambar-${kop.id}`} name="gambar" type="file" accept="image/*" />
                      </div>
                      <label className="check">
                        <input type="checkbox" name="isActive" defaultChecked={kop.isActive} /> Kop aktif
                      </label>
                      <label className="check">
                        <input type="checkbox" name="isDefault" defaultChecked={kop.isDefault} /> Kop default (dipakai PDF
                        agenda dan surat)
                      </label>
                      <button className="btn btn-sm btn-primary" type="submit">
                        Simpan kop
                      </button>
                    </form>
                  </details>
                </article>
              ))}

              <article className="kop-item">
                <div className="row" style={{ gap: 8, marginBottom: 8 }}>
                  <PenTool size={15} strokeWidth={1.5} aria-hidden />
                  <div className="list-title">Kop baru</div>
                </div>
                <form action={simpanKop} className="stack-sm">
                  <div className="form-grid">
                    <div className="field">
                      <label className="label" htmlFor="namaUnitBaru">
                        Nama unit
                      </label>
                      <input className="input" id="namaUnitBaru" name="namaUnit" placeholder="Kop Panitia" required />
                    </div>
                    <div className="field">
                      <label className="label" htmlFor="instansiBaru">
                        Baris instansi
                      </label>
                      <input className="input" id="instansiBaru" name="instansi" placeholder="YAYASAN ..." required />
                    </div>
                  </div>
                  <div className="field">
                    <label className="label" htmlFor="subBaru">
                      Baris unit
                    </label>
                    <input className="input" id="subBaru" name="subInstansi" placeholder="PANITIA ..." />
                  </div>
                  <div className="field">
                    <label className="label" htmlFor="alamatBaru">
                      Alamat
                    </label>
                    <input className="input" id="alamatBaru" name="alamat" />
                  </div>
                  <div className="field">
                    <label className="label" htmlFor="kontakBaru">
                      Kontak
                    </label>
                    <input className="input" id="kontakBaru" name="kontak" />
                  </div>
                  <div className="field">
                    <label className="label" htmlFor="gambarBaru">
                      Gambar kop (opsional)
                    </label>
                    <input className="file-input" id="gambarBaru" name="gambar" type="file" accept="image/*" />
                  </div>
                  <label className="check">
                    <input type="checkbox" name="isActive" defaultChecked /> Kop aktif
                  </label>
                  <label className="check">
                    <input type="checkbox" name="isDefault" /> Kop default (dipakai PDF agenda dan surat)
                  </label>
                  <button className="btn btn-primary" type="submit">
                    Tambah kop
                  </button>
                </form>
              </article>
            </div>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">Pejabat & tanda tangan</h2>
              <p className="panel-meta">
                {ttids.length} penandatangan. Unggah PNG transparan untuk tanda tangan dan stempel.
              </p>
            </div>
            <PenTool size={16} strokeWidth={1.5} aria-hidden />
          </div>
          <div className="panel-body">
            <div className="cols-2">
              {ttids.map((pejabat) => (
                <article className="kop-item" key={pejabat.id}>
                  <div className="row-between" style={{ alignItems: "flex-start" }}>
                    <div>
                      <div className="list-title">{pejabat.namaPejabat}</div>
                      <div className="list-meta">{pejabat.jabatan}</div>
                      <div className="list-meta mono">{pejabat.nomorInduk ?? "Tanpa nomor induk"}</div>
                    </div>
                    {pejabat.ttdPath || pejabat.stempelPath ? (
                      <div className="row" style={{ gap: 6, alignItems: "flex-start" }}>
                        {pejabat.ttdPath ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img className="ttd-thumb" src={`/api/berkas/${pejabat.ttdPath}`} alt="Tanda tangan" />
                        ) : null}
                        {pejabat.stempelPath ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img className="ttd-thumb" src={`/api/berkas/${pejabat.stempelPath}`} alt="Stempel" />
                        ) : null}
                      </div>
                    ) : (
                      <span className="hint">Tanpa gambar</span>
                    )}
                  </div>
                  <details className="disclosure">
                    <summary>Ubah data</summary>
                    <form action={simpanTtd} className="stack-sm" style={{ paddingBottom: 6 }}>
                      <input type="hidden" name="id" value={pejabat.id} />
                      <div className="field">
                        <label className="label" htmlFor={`nama-${pejabat.id}`}>
                          Nama pejabat
                        </label>
                        <input
                          className="input"
                          id={`nama-${pejabat.id}`}
                          name="namaPejabat"
                          defaultValue={pejabat.namaPejabat}
                          required
                        />
                      </div>
                      <div className="field">
                        <label className="label" htmlFor={`jabatan-${pejabat.id}`}>
                          Jabatan
                        </label>
                        <input className="input" id={`jabatan-${pejabat.id}`} name="jabatan" defaultValue={pejabat.jabatan} required />
                      </div>
                      <div className="field">
                        <label className="label" htmlFor={`induk-${pejabat.id}`}>
                          NIP / NIY
                        </label>
                        <input className="input" id={`induk-${pejabat.id}`} name="nomorInduk" defaultValue={pejabat.nomorInduk ?? ""} />
                      </div>
                      <div className="form-grid">
                        <div className="field">
                          <label className="label" htmlFor={`ttd-${pejabat.id}`}>
                            Gambar tanda tangan
                          </label>
                          <input className="file-input" id={`ttd-${pejabat.id}`} name="ttd" type="file" accept="image/*" />
                        </div>
                        <div className="field">
                          <label className="label" htmlFor={`stempel-${pejabat.id}`}>
                            Gambar stempel
                          </label>
                          <input
                            className="file-input"
                            id={`stempel-${pejabat.id}`}
                            name="stempel"
                            type="file"
                            accept="image/*"
                          />
                        </div>
                      </div>
                      <button className="btn btn-sm btn-primary" type="submit">
                        Simpan data
                      </button>
                    </form>
                  </details>
                </article>
              ))}

              <article className="kop-item">
                <div className="row" style={{ gap: 8, marginBottom: 8 }}>
                  <PenTool size={15} strokeWidth={1.5} aria-hidden />
                  <div className="list-title">Pejabat baru</div>
                </div>
                <form action={simpanTtd} className="stack-sm">
                  <div className="field">
                    <label className="label" htmlFor="namaPejabatBaru">
                      Nama pejabat
                    </label>
                    <input className="input" id="namaPejabatBaru" name="namaPejabat" required />
                  </div>
                  <div className="field">
                    <label className="label" htmlFor="jabatanBaru">
                      Jabatan
                    </label>
                    <input className="input" id="jabatanBaru" name="jabatan" placeholder="Kepala Sekolah" required />
                  </div>
                  <div className="field">
                    <label className="label" htmlFor="indukBaru">
                      NIP / NIY
                    </label>
                    <input className="input" id="indukBaru" name="nomorInduk" />
                  </div>
                  <div className="form-grid">
                    <div className="field">
                      <label className="label" htmlFor="ttdBaru">
                        Tanda tangan
                      </label>
                      <input className="file-input" id="ttdBaru" name="ttd" type="file" accept="image/*" />
                    </div>
                    <div className="field">
                      <label className="label" htmlFor="stempelBaru">
                        Stempel
                      </label>
                      <input className="file-input" id="stempelBaru" name="stempel" type="file" accept="image/*" />
                    </div>
                  </div>
                  <button className="btn btn-primary" type="submit">
                    Tambah pejabat
                  </button>
                </form>
              </article>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
