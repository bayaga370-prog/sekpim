import { formatTanggal } from "@/lib/format";
import { FORMAT_DEFAULT, gayaBadan, gayaParagraf, paragrafSiap, type FormatSurat } from "@/lib/formatSurat";

export type KopTampil = {
  instansi: string;
  subInstansi?: string | null;
  alamat?: string | null;
  kontak?: string | null;
  gambarPath?: string | null;
};

export type PejabatTampil = {
  nama: string;
  jabatan: string;
  nomorInduk?: string | null;
  ttdPath?: string | null;
  stempelPath?: string | null;
};

export function PaperPreview({
  kop,
  pejabat,
  kota,
  nomor,
  tanggal,
  perihal,
  tujuan,
  paragraf,
  kertas = "A4",
  draft = false,
  tampilkanPerihal = true,
  format = FORMAT_DEFAULT,
}: {
  kop: KopTampil | null;
  pejabat: PejabatTampil | null;
  kota: string;
  nomor: string;
  tanggal: Date | string;
  perihal: string;
  tujuan: string[];
  paragraf: string[];
  kertas?: "A4" | "F4";
  draft?: boolean;
  tampilkanPerihal?: boolean;
  format?: FormatSurat;
}) {
  return (
    <div className="paper-holder">
      <article className={`paper ${kertas === "F4" ? "f4" : ""}`} aria-label="Pratinjau surat">
        {draft ? <span className="paper-draft">DRAF</span> : null}

        <div className="paper-kop">
          {kop?.gambarPath ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/berkas/${kop.gambarPath}`} alt={`Kop ${kop.instansi}`} />
          ) : (
            <>
              <div className="instansi">{kop?.instansi ?? "Nama instansi"}</div>
              {kop?.subInstansi ? <div className="unit">{kop.subInstansi}</div> : null}
              <div className="alamat">
                {[kop?.alamat, kop?.kontak].filter(Boolean).join("  |  ") || "Alamat dan kontak instansi"}
              </div>
            </>
          )}
        </div>
        {kop?.gambarPath ? <div style={{ height: 14 }} /> : <div className="paper-rule" />}

        <div className="paper-date">
          {kota}, {formatTanggal(tanggal)}
        </div>

        <div className="paper-meta">
          <span>Nomor</span>
          <span>:</span>
          <span className="mono">{nomor || "____/____/____"}</span>
          <span>Lampiran</span>
          <span>:</span>
          <span>-</span>
          {tampilkanPerihal ? (
            <>
              <span>Perihal</span>
              <span>:</span>
              <span>{perihal || "Perihal surat"}</span>
            </>
          ) : null}
        </div>

        <div className="paper-address">
          <div>Kepada Yth.</div>
          {(tujuan.length ? tujuan : ["Tujuan surat"]).map((baris, index) => (
            <div key={`${baris}-${index}`} className="indent">
              {baris}
            </div>
          ))}
          <div className="indent">di tempat</div>
        </div>

        <div className="paper-body" style={gayaBadan(format)}>
          {paragraf.length === 0 ? <p style={gayaParagraf(format)}>Badan surat akan tampil di sini.</p> : null}
          {paragrafSiap(paragraf, format).map((isi, index) => (
            <p key={index} style={gayaParagraf(format)}>
              {isi}
            </p>
          ))}
        </div>

        {pejabat ? (
          <div className="paper-sign">
            <div>Hormat kami,</div>
            <div>{pejabat.jabatan}</div>
            {pejabat.stempelPath ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="stamp" src={`/api/berkas/${pejabat.stempelPath}`} alt="Stempel" style={{ maxHeight: "20mm" }} />
            ) : null}
            {pejabat.ttdPath ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="ttd" src={`/api/berkas/${pejabat.ttdPath}`} alt={`Tanda tangan ${pejabat.nama}`} />
            ) : null}
            <div className="name">{pejabat.nama}</div>
            <div className="name-rule" />
            {pejabat.nomorInduk ? <div>{pejabat.nomorInduk}</div> : null}
          </div>
        ) : null}
      </article>
    </div>
  );
}
