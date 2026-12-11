import Link from "next/link";
import { ArrowRight, FileText, Inbox, PenLine, Upload } from "lucide-react";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { Empty } from "@/components/Empty";
import { formatTanggal, formatTanggalPendek, namaBulan } from "@/lib/format";
import { STATUS_MASUK } from "@/lib/config";
import { pratinjauNomor } from "@/lib/surat";

export const dynamic = "force-dynamic";

const BULAN_PENDEK = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

function potong(teks: string, panjang = 90): string {
  const bersih = teks.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return bersih.length > panjang ? `${bersih.slice(0, panjang)}...` : bersih;
}

export default async function Ringkasan() {
  const sekarang = new Date();
  const awalBulan = new Date(sekarang.getFullYear(), sekarang.getMonth(), 1);
  const awalBulanLalu = new Date(sekarang.getFullYear(), sekarang.getMonth() - 1, 1);
  const awalEnamBulan = new Date(sekarang.getFullYear(), sekarang.getMonth() - 5, 1);

  const [bulanIni, bulanLalu, belumDibalas, perluTinjau, terbitEnam, terbaru, tindakan, jenis] =
    await Promise.all([
      db.arsipSuratKeluar.count({ where: { tanggal: { gte: awalBulan } } }),
      db.arsipSuratKeluar.count({ where: { tanggal: { gte: awalBulanLalu, lt: awalBulan } } }),
      db.arsipSuratMasuk.count({ where: { status: "BELUM_DIBALAS" } }),
      db.arsipSuratMasuk.count({ where: { status: "PERLU_TINJAU" } }),
      db.arsipSuratKeluar.findMany({
        where: { tanggal: { gte: awalEnamBulan } },
        select: { tanggal: true },
      }),
      db.arsipSuratKeluar.findMany({
        orderBy: { tanggal: "desc" },
        take: 5,
        include: { jenis: true },
      }),
      db.arsipSuratMasuk.findMany({
        where: { status: { in: ["BELUM_DIBALAS", "PERLU_TINJAU"] } },
        orderBy: { tanggalAsal: "asc" },
        take: 4,
        include: { jenis: true },
      }),
      db.masterJenisSurat.findMany({ orderBy: { updatedAt: "desc" }, take: 5 }),
    ]);

  const urutanBulan = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(sekarang.getFullYear(), sekarang.getMonth() - 5 + i, 1);
    return { kunci: `${d.getFullYear()}-${d.getMonth()}`, bulan: d.getMonth(), tahun: d.getFullYear(), jumlah: 0 };
  });
  for (const surat of terbitEnam) {
    const kunci = `${surat.tanggal.getFullYear()}-${surat.tanggal.getMonth()}`;
    const slot = urutanBulan.find((b) => b.kunci === kunci);
    if (slot) slot.jumlah += 1;
  }
  const puncak = Math.max(1, ...urutanBulan.map((b) => b.jumlah));

  const palingSering = await db.arsipSuratKeluar.groupBy({
    by: ["jenisSuratId"],
    where: { tanggal: { gte: awalBulan } },
    _count: { jenisSuratId: true },
    orderBy: { _count: { jenisSuratId: "desc" } },
    take: 1,
  });

  let jenisNomor = jenis[0] ?? null;
  if (palingSering.length > 0) {
    const kandidat = await db.masterJenisSurat.findUnique({ where: { id: palingSering[0].jenisSuratId } });
    if (kandidat) jenisNomor = kandidat;
  }
  const nomorBerikutnya = jenisNomor ? await pratinjauNomor(jenisNomor.id, sekarang) : "Belum ada jenis";

  const selisih = bulanIni - bulanLalu;
  const catatanSelisih =
    selisih === 0
      ? `Sama dengan ${namaBulan(awalBulanLalu.getMonth())}`
      : `${selisih > 0 ? "+" : ""}${selisih} vs ${namaBulan(awalBulanLalu.getMonth())}`;

  return (
    <>
      <PageHeader
        eyebrow={`Kamis, ${formatTanggal(sekarang)}`}
        title="Ringkasan sekretariat"
        sub="Register surat bulan ini, antrean yang menunggu tindakan, dan acuan teks terbaru untuk setiap jenis surat."
        actions={
          <>
            <Link className="btn" href="/inisiasi">
              <Upload size={15} strokeWidth={1.5} aria-hidden />
              Unggah arsip
            </Link>
            <Link className="btn btn-primary" href="/surat/baru">
              <PenLine size={15} strokeWidth={1.5} aria-hidden />
              Buat surat
            </Link>
          </>
        }
      />

      <div className="content">
        <div className="grid-2">
          <div className="stack">
            <section className="panel" aria-labelledby="register-judul">
              <div className="panel-head">
                <div>
                  <h2 className="panel-title" id="register-judul">
                    Register {namaBulan(sekarang.getMonth())} {sekarang.getFullYear()}
                  </h2>
                  <p className="panel-meta">Buku agenda surat keluar dan masuk</p>
                </div>
                <Link className="btn btn-sm btn-ghost" href="/arsip">
                  Buku agenda
                  <ArrowRight size={14} strokeWidth={1.5} aria-hidden />
                </Link>
              </div>
              <div className="stats">
                <div className="stat">
                  <div className="stat-label">Surat keluar</div>
                  <div className="stat-value">{bulanIni}</div>
                  <div className="stat-note">
                    {selisih > 0 ? <span className="up">{catatanSelisih}</span> : catatanSelisih}
                  </div>
                </div>
                <div className="stat">
                  <div className="stat-label">Belum dibalas</div>
                  <div className="stat-value">{belumDibalas}</div>
                  <div className="stat-note">
                    {perluTinjau > 0 ? `${perluTinjau} surat perlu ditinjau` : "Semua sudah ditinjau"}
                  </div>
                </div>
                <div className="stat">
                  <div className="stat-label">Nomor berikutnya</div>
                  <div className="stat-value small">{nomorBerikutnya}</div>
                  <div className="stat-note">{jenisNomor ? jenisNomor.namaJenis : "Belum ada jenis surat"}</div>
                </div>
              </div>
            </section>

            <section className="panel" aria-labelledby="chart-judul">
              <div className="panel-head">
                <div>
                  <h2 className="panel-title" id="chart-judul">
                    Surat terbit, enam bulan terakhir
                  </h2>
                  <p className="panel-meta">Jumlah surat keluar per bulan</p>
                </div>
                <span className="chip">
                  <span style={{ width: 6, height: 6, background: "var(--seal)", borderRadius: 2 }} />{" "}
                  {namaBulan(sekarang.getMonth())}
                </span>
              </div>
              <div className="panel-body">
                <div className="chart">
                  <div className="chart-lines" aria-hidden>
                    <span />
                    <span />
                    <span />
                    <span />
                  </div>
                  {urutanBulan.map((b) => {
                    const aktif = b.bulan === sekarang.getMonth() && b.tahun === sekarang.getFullYear();
                    return (
                      <div className="chart-col" key={b.kunci}>
                        <span className="chart-figure">{b.jumlah === 0 ? "" : b.jumlah}</span>
                        <div
                          className="chart-bar"
                          data-current={aktif}
                          style={{ height: `${Math.max(3, Math.round((b.jumlah / puncak) * 100))}%` }}
                          title={`${b.jumlah} surat pada ${namaBulan(b.bulan)} ${b.tahun}`}
                        />
                        <span className="chart-label">{BULAN_PENDEK[b.bulan]}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>

            <section className="panel" aria-labelledby="terbaru-judul">
              <div className="panel-head">
                <h2 className="panel-title" id="terbaru-judul">
                  Terakhir diterbitkan
                </h2>
                <Link className="btn btn-sm btn-ghost" href="/arsip">
                  Semua surat keluar
                  <ArrowRight size={14} strokeWidth={1.5} aria-hidden />
                </Link>
              </div>
              {terbaru.length === 0 ? (
                <Empty icon={FileText} title="Belum ada surat keluar">
                  Buat surat pertama, atau unggah arsip PDF lama untuk memulai acuan.
                </Empty>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th className="reg">Reg</th>
                        <th>Nomor &amp; perihal</th>
                        <th>Tujuan</th>
                        <th>Tanggal</th>
                        <th>Jenis</th>
                      </tr>
                    </thead>
                    <tbody>
                      {terbaru.map((surat) => (
                        <tr key={surat.id}>
                          <td className="reg">{surat.nomorLengkap.split("/")[0]}</td>
                          <td>
                            <Link className="cell-title" href={`/surat/${surat.id}`}>
                              {potong(surat.perihal, 62)}
                            </Link>
                            <div className="cell-sub mono">{surat.nomorLengkap}</div>
                          </td>
                          <td className="secondary">{potong(surat.tujuan, 32)}</td>
                          <td className="num muted">{formatTanggalPendek(surat.tanggal)}</td>
                          <td>
                            <span className="chip">{surat.jenis.kodeSurat}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          <div className="stack">
            <section className="panel" aria-labelledby="tindakan-judul">
              <div className="panel-head">
                <h2 className="panel-title" id="tindakan-judul">
                  Perlu tindakan
                </h2>
                <span className="panel-meta">{belumDibalas + perluTinjau} surat</span>
              </div>
              {tindakan.length === 0 ? (
                <Empty icon={Inbox} title="Tidak ada surat menunggu">
                  Semua surat masuk sudah dibalas atau ditinjau.
                </Empty>
              ) : (
                <div className="list">
                  {tindakan.map((surat) => (
                    <Link className="list-item" href={`/surat/baru?masuk=${surat.id}`} key={surat.id}>
                      <div>
                        <div className="list-title">{potong(surat.perihal, 54)}</div>
                        <div className="list-meta">
                          {surat.pengirim} · {formatTanggalPendek(surat.tanggalAsal)}
                        </div>
                        <div className="list-meta mono">{surat.nomorAsal}</div>
                      </div>
                      <span className="status" data-tone={surat.status === "PERLU_TINJAU" ? "warn" : "seal"}>
                        {STATUS_MASUK[surat.status]}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </section>

            <section className="panel" aria-labelledby="acuan-judul">
              <div className="panel-head">
                <div>
                  <h2 className="panel-title" id="acuan-judul">
                    Acuan berjalan
                  </h2>
                  <p className="panel-meta">Teks terbaru per jenis surat</p>
                </div>
                <Link className="btn btn-sm btn-ghost" href="/jenis">
                  Kelola
                </Link>
              </div>
              {jenis.length === 0 ? (
                <Empty icon={FileText} title="Belum ada jenis surat" />
              ) : (
                <div className="list">
                  {jenis.map((item) => (
                    <div className="list-item" key={item.id}>
                      <div style={{ minWidth: 0 }}>
                        <div className="list-title">
                          {item.namaJenis}{" "}
                          <span className="mono muted" style={{ fontSize: 11.5 }}>
                            {item.kodeSurat}
                          </span>
                        </div>
                        <div className="list-meta">{potong(item.latestBaseText, 58)}</div>
                      </div>
                      <span className="list-meta" style={{ whiteSpace: "nowrap" }}>
                        {formatTanggalPendek(item.updatedAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {perluTinjau > 0 ? (
              <section className="panel" aria-labelledby="tinjau-judul">
                <div className="panel-head">
                  <h2 className="panel-title" id="tinjau-judul">
                    Hasil klasifikasi
                  </h2>
                </div>
                <div className="panel-body stack-sm">
                  <p className="hint">
                    {perluTinjau} surat masuk dibaca dengan keyakinan rendah. Cek nomor, tanggal, dan pengirimnya
                    sebelum dipakai sebagai acuan balasan.
                  </p>
                  <Link className="btn btn-sm" href="/inisiasi#tinjauan">
                    Tinjau sekarang
                    <ArrowRight size={14} strokeWidth={1.5} aria-hidden />
                  </Link>
                </div>
              </section>
            ) : null}
          </div>
        </div>
      </div>
    </>
  );
}
