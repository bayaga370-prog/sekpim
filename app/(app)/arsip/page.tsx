import Link from "next/link";
import { Archive, Download, Inbox, PenLine, Search } from "lucide-react";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { Empty } from "@/components/Empty";
import { formatTanggalPendek } from "@/lib/format";
import { STATUS_MASUK } from "@/lib/config";
import { ubahStatusMasuk, reEkstrakSemuaArsip } from "@/lib/actions";

export const dynamic = "force-dynamic";

function potong(teks: string, panjang = 70): string {
  return teks.length > panjang ? `${teks.slice(0, panjang)}...` : teks;
}

export default async function ArsipPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; q?: string; simpan?: string }>;
}) {
  const params = await searchParams;
  const tab = params.tab === "masuk" ? "masuk" : "keluar";
  const q = (params.q ?? "").trim();

  const [jumlahKeluar, jumlahMasuk, belumDibalas] = await Promise.all([
    db.arsipSuratKeluar.count(),
    db.arsipSuratMasuk.count(),
    db.arsipSuratMasuk.count({ where: { status: "BELUM_DIBALAS" } }),
  ]);

  const keluar = await db.arsipSuratKeluar.findMany({
    where: q
      ? {
          OR: [
            { nomorLengkap: { contains: q } },
            { tujuan: { contains: q } },
            { perihal: { contains: q } },
          ],
        }
      : undefined,
    orderBy: { tanggal: "desc" },
    take: 100,
    include: { jenis: true },
  });

  const masuk = await db.arsipSuratMasuk.findMany({
    where: {
      AND: [
        q
          ? {
              OR: [
                { nomorAsal: { contains: q } },
                { pengirim: { contains: q } },
                { perihal: { contains: q } },
              ],
            }
          : {},
      ],
    },
    orderBy: { tanggalAsal: "desc" },
    take: 100,
    include: { jenis: true },
  });

  return (
    <>
      <PageHeader
        eyebrow="Modul 7"
        title="Buku agenda"
        sub="Riwayat surat keluar dan masuk. Setiap baris bisa dipakai lagi sebagai acuan atau balasan."
        actions={
          <>
            <button
              className="btn btn-primary"
              onClick={async () => {
                const result = await reEkstrakSemuaArsip();
                alert(`Re-ekstrak selesai: ${result.bhasil} berhasil, ${result.gagal} gagal dari ${result.total} total`);
                window.location.reload();
              }}
              disabled={jumlahKeluar + jumlahMasuk === 0}
            >
              <RotateCcwCcw size={15} strokeWidth={1.5} aria-hidden />
              Re-ekstrak Semua PDF Lama
            </button>
            <Link className="btn" href="/inisiasi">
              <Inbox size={15} strokeWidth={1.5} aria-hidden />
              Unggah surat masuk
            </Link>
            <Link className="btn btn-primary" href="/surat/baru">
              <PenLine size={15} strokeWidth={1.5} aria-hidden />
              Buat surat
            </Link>
          </>
        }
      />

      <div className="content">
        <section className="panel">
          <div className="panel-head">
            <div className="row" style={{ gap: 18 }}>
              <div>
                <div className="panel-title">{jumlahKeluar} surat keluar</div>
                <div className="panel-meta">Nomor urut sesuai register</div>
              </div>
              <div className="divider" style={{ width: 1, height: 30, background: "var(--line)" }} />
              <div>
                <div className="panel-title">{jumlahMasuk} surat masuk</div>
                <div className="panel-meta">{belumDibalas} belum dibalas</div>
              </div>
            </div>
            <form className="row" action="/arsip" method="get">
              <input type="hidden" name="tab" value={tab} />
              <div style={{ position: "relative" }}>
                <Search
                  size={15}
                  strokeWidth={1.5}
                  aria-hidden
                  style={{ position: "absolute", left: 10, top: 10, color: "var(--ink-3)" }}
                />
                <input
                  className="input"
                  name="q"
                  defaultValue={q}
                  placeholder="Cari nomor, perihal, atau pengirim"
                  style={{ paddingLeft: 32, width: 280 }}
                />
              </div>
              <button className="btn btn-sm" type="submit">
                Cari
              </button>
            </form>
          </div>

          <div className="tabs">
            <Link className="tab" data-active={tab === "keluar"} href={`/arsip?tab=keluar${q ? `&q=${encodeURIComponent(q)}` : ""}`}>
              Surat keluar ({jumlahKeluar})
            </Link>
            <Link className="tab" data-active={tab === "masuk"} href={`/arsip?tab=masuk${q ? `&q=${encodeURIComponent(q)}` : ""}`}>
              Surat masuk ({jumlahMasuk})
            </Link>
          </div>

          {tab === "keluar" ? (
            keluar.length === 0 ? (
              <Empty icon={Archive} title="Belum ada surat keluar">
                Surat yang terbit akan tercatat di sini dengan nomor dan berkas PDF-nya.
              </Empty>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th className="reg">Reg</th>
                      <th>Surat</th>
                      <th>Tujuan</th>
                      <th>Jenis</th>
                      <th>Tanggal</th>
                      <th style={{ width: 150 }}>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {keluar.map((surat) => (
                      <tr key={surat.id}>
                        <td className="reg">{surat.nomorLengkap.split("/")[0]}</td>
                        <td>
                          <Link className="cell-title" href={`/surat/${surat.id}`}>
                            {potong(surat.perihal)}
                          </Link>
                          <div className="cell-sub mono">{surat.nomorLengkap}</div>
                        </td>
                        <td className="secondary">{potong(surat.tujuan, 32)}</td>
                        <td>
                          <span className="chip">{surat.jenis.namaJenis}</span>
                        </td>
                        <td className="num muted" style={{ whiteSpace: "nowrap" }}>
                          {formatTanggalPendek(surat.tanggal)}
                        </td>
                        <td>
                          <div className="row" style={{ gap: 4 }}>
                            <a
                              className="btn btn-sm btn-ghost"
                              href={`/api/surat/${surat.id}/pdf`}
                              target="_blank"
                              rel="noreferrer"
                              title="Unduh PDF"
                            >
                              <Download size={14} strokeWidth={1.5} aria-hidden />
                              PDF
                            </a>
                            <Link className="btn btn-sm btn-ghost" href={`/surat/baru?acuan=${surat.id}`}>
                              Pakai lagi
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : masuk.length === 0 ? (
            <Empty icon={Inbox} title="Belum ada surat masuk">
              Unggah PDF surat masuk, atau tambahkan lewat inisiasi arsip.
            </Empty>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th className="reg">No</th>
                    <th>Surat masuk</th>
                    <th>Pengirim</th>
                    <th>Jenis</th>
                    <th>Tanggal</th>
                    <th>Status</th>
                    <th style={{ width: 190 }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {masuk.map((surat, index) => (
                    <tr key={surat.id}>
                      <td className="reg">{String(index + 1).padStart(3, "0")}</td>
                      <td>
                        <div className="cell-title">{potong(surat.perihal)}</div>
                        <div className="cell-sub mono">{surat.nomorAsal}</div>
                        {surat.ringkasanAi ? <div className="cell-sub">{potong(surat.ringkasanAi, 100)}</div> : null}
                      </td>
                      <td className="secondary">{potong(surat.pengirim, 30)}</td>
                      <td>{surat.jenis ? <span className="chip">{surat.jenis.namaJenis}</span> : <span className="muted">-</span>}</td>
                      <td className="num muted" style={{ whiteSpace: "nowrap" }}>
                        {formatTanggalPendek(surat.tanggalAsal)}
                      </td>
                      <td>
                        <span className="status" data-tone={surat.status === "SUDAH_DIBALAS" ? "ok" : surat.status === "PERLU_TINJAU" ? "warn" : "seal"}>
                          {STATUS_MASUK[surat.status]}
                        </span>
                      </td>
                      <td>
                        <div className="row" style={{ gap: 4, flexWrap: "wrap" }}>
                          {surat.status !== "SUDAH_DIBALAS" ? (
                            <Link className="btn btn-sm" href={`/surat/baru?masuk=${surat.id}`}>
                              Buat balasan
                            </Link>
                          ) : null}
                          {surat.pdfPath ? (
                            <a
                              className="btn btn-sm btn-ghost"
                              href={`/api/berkas/${surat.pdfPath}`}
                              target="_blank"
                              rel="noreferrer"
                            >
                              PDF
                            </a>
                          ) : null}
                          {surat.status === "SUDAH_DIBALAS" ? (
                            <form action={ubahStatusMasuk}>
                              <input type="hidden" name="id" value={surat.id} />
                              <input type="hidden" name="status" value="BELUM_DIBALAS" />
                              <button className="btn btn-sm btn-ghost" type="submit">
                                Buka lagi
                              </button>
                            </form>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {params.simpan === "status" ? (
          <p className="hint">Status surat masuk diperbarui.</p>
        ) : null}
      </div>
    </>
  );
}
