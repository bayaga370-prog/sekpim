import { Globe, Image as ImageIcon, Save } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Notice } from "@/components/Notice";
import { ambilPengaturan } from "@/lib/pengaturan";
import { simpanPengaturan } from "@/lib/actions";
import { wajibMasuk } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function PengaturanPage({
  searchParams,
}: {
  searchParams: Promise<{ simpan?: string; galat?: string }>;
}) {
  await wajibMasuk(["ADMIN"]);
  const [params, situs] = await Promise.all([searchParams, ambilPengaturan(true)]);

  return (
    <>
      <PageHeader
        eyebrow="Sistem"
        title="Pengaturan umum"
        sub="Nama situs, deskripsi mesin pencari, alamat, logo, dan favicon. Perubahan langsung dipakai judul tab dan halaman login."
        actions={null}
      />

      <div className="content">
        {params.simpan ? <Notice tone="ok">Pengaturan situs disimpan.</Notice> : null}
        {params.galat ? <Notice tone="seal">{params.galat.slice(0, 300)}</Notice> : null}

        <form action={simpanPengaturan} className="stack" encType="multipart/form-data">
          <section className="panel">
            <div className="panel-head">
              <div>
                <h2 className="panel-title">Identitas situs</h2>
                <p className="panel-meta">Dipakai di judul tab, metadata, dan halaman masuk</p>
              </div>
              <Globe size={16} strokeWidth={1.5} aria-hidden />
            </div>
            <div className="panel-body stack">
              <div className="form-grid">
                <div className="field">
                  <label className="label" htmlFor="namaSitus">
                    Nama situs <span className="muted">(wajib)</span>
                  </label>
                  <input
                    className="input"
                    id="namaSitus"
                    name="namaSitus"
                    defaultValue={situs.namaSitus}
                    maxLength={80}
                    required
                  />
                </div>
                <div className="field">
                  <label className="label" htmlFor="kataKunci">
                    Kata kunci SEO
                  </label>
                  <input
                    className="input"
                    id="kataKunci"
                    name="kataKunci"
                    defaultValue={situs.kataKunci ?? ""}
                    placeholder="surat, arsip, sekretariat"
                    maxLength={240}
                  />
                  <p className="hint">Pisahkan dengan koma.</p>
                </div>
              </div>

              <div className="field">
                <label className="label" htmlFor="deskripsi">
                  Deskripsi situs (meta description) <span className="muted">(wajib)</span>
                </label>
                <textarea
                  className="textarea"
                  id="deskripsi"
                  name="deskripsi"
                  rows={3}
                  defaultValue={situs.deskripsi}
                  maxLength={300}
                  required
                />
                <p className="hint">Idealnya 120 sampai 160 karakter.</p>
              </div>

              <div className="form-grid">
                <div className="field">
                  <label className="label" htmlFor="alamat">
                    Alamat instansi
                  </label>
                  <input className="input" id="alamat" name="alamat" defaultValue={situs.alamat ?? ""} maxLength={200} />
                </div>
                <div className="field">
                  <label className="label" htmlFor="telepon">
                    Telepon / kontak
                  </label>
                  <input className="input" id="telepon" name="telepon" defaultValue={situs.telepon ?? ""} maxLength={120} />
                </div>
              </div>

              <div className="field">
                <label className="label" htmlFor="email">
                  Email
                </label>
                <input className="input" id="email" name="email" type="email" defaultValue={situs.email ?? ""} maxLength={120} />
              </div>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <div>
                <h2 className="panel-title">Logo & favicon</h2>
                <p className="panel-meta">PNG, JPG, atau WEBP. Maksimal 2 MB per berkas.</p>
              </div>
              <ImageIcon size={16} strokeWidth={1.5} aria-hidden />
            </div>
            <div className="panel-body">
              <div className="cols-2">
                <div className="stack-sm">
                  <span className="label">Logo situs</span>
                  {situs.logoPath ? (
                    <div className="aset-preview">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/api/berkas/${situs.logoPath}`} alt="Logo situs" />
                    </div>
                  ) : (
                    <p className="hint">Belum ada logo. Huruf awal nama situs dipakai sebagai tanda.</p>
                  )}
                  <input className="file-input" type="file" name="logo" accept="image/png,image/jpeg,image/webp" />
                </div>

                <div className="stack-sm">
                  <span className="label">Favicon</span>
                  {situs.faviconPath ? (
                    <div className="aset-preview aset-preview-sm">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/api/berkas/${situs.faviconPath}`} alt="Favicon situs" />
                    </div>
                  ) : (
                    <p className="hint">Belum ada favicon. Ikon bawaan browser dipakai.</p>
                  )}
                  <input
                    className="file-input"
                    type="file"
                    name="favicon"
                    accept="image/png,image/jpeg,image/webp"
                  />
                </div>
              </div>
            </div>
          </section>

          <div className="row-between">
            <p className="hint" style={{ maxWidth: "52ch" }}>
              Gambar kop dan tanda tangan tetap diatur di menu Kop & tanda tangan.
            </p>
            <button className="btn btn-primary" type="submit">
              <Save size={15} strokeWidth={1.5} aria-hidden />
              Simpan pengaturan
            </button>
          </div>
        </form>
      </div>
    </>
  );
}
