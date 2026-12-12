"use client";

import { useEffect, useRef, useState } from "react";
import { formatTanggal } from "@/lib/format";
import {
  FORMAT_DEFAULT,
  gayaBadan,
  gayaParagraf,
  paragrafSiap,
  type FormatSurat,
} from "@/lib/formatSurat";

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

type PosisiPatch = Partial<
  Pick<FormatSurat, "ttdX" | "ttdY" | "stempelX" | "stempelY">
>;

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
  format,
  draggable = false,
  onPosisiChange,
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
  draggable?: boolean;
  onPosisiChange?: (patch: PosisiPatch) => void;
}) {
  const f = format ?? FORMAT_DEFAULT;
  const mediaRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{
    target: "ttd" | "stempel";
    startX: number;
    startY: number;
    baseX: number;
    baseY: number;
  } | null>(null);

  useEffect(() => {
    if (!drag) return;
    function onMove(e: PointerEvent) {
      const el = mediaRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const mmPerPx = 68 / rect.width; // sign block width ~68mm
      const dx = (e.clientX - drag!.startX) * mmPerPx;
      const dy = (e.clientY - drag!.startY) * mmPerPx;
      const patch: PosisiPatch =
        drag!.target === "ttd"
          ? { ttdX: drag!.baseX + dx, ttdY: drag!.baseY + dy }
          : { stempelX: drag!.baseX + dx, stempelY: drag!.baseY + dy };
      onPosisiChange?.(patch);
    }
    function onUp() {
      setDrag(null);
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [drag, onPosisiChange]);

  function mulaiDrag(target: "ttd" | "stempel", e: React.PointerEvent) {
    if (!draggable) return;
    e.preventDefault();
    e.stopPropagation();
    const baseX = target === "ttd" ? f.ttdX : f.stempelX;
    const baseY = target === "ttd" ? f.ttdY : f.stempelY;
    setDrag({ target, startX: e.clientX, startY: e.clientY, baseX, baseY });
  }

  return (
    <div className="paper-holder">
      <article className={`paper ${kertas === "F4" ? "f4" : ""}`} aria-label="Pratinjau surat">
        {draft ? <span className="paper-draft">DRAF</span> : null}
        <div className="letter-container">
        <div className="paper-kop">
          {kop?.gambarPath ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/api/berkas/${kop.gambarPath}`}
              alt={`Kop ${kop.instansi}`}
              style={{ width: "100%", height: "auto", display: "block", margin: "0 auto", objectFit: "contain" }}
            />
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

        <table style={{ borderCollapse: "collapse", width: "100%" }}>
          <tbody>
            <tr>
              <td style={{ width: "85px", padding: "2px 0", verticalAlign: "top" }}>Nomor</td>
              <td style={{ width: "15px", padding: "2px 0", textAlign: "center", verticalAlign: "top" }}>:</td>
              <td style={{ width: "auto", padding: "2px 0", verticalAlign: "top" }}>{nomor || "____/____/____"}</td>
              <td style={{ width: "auto", padding: "2px 0", textAlign: "right", verticalAlign: "top" }}>{kota}, {formatTanggal(tanggal)}</td>
            </tr>
            <tr>
              <td style={{ width: "85px", padding: "2px 0", verticalAlign: "top" }}>Lampiran</td>
              <td style={{ width: "15px", padding: "2px 0", textAlign: "center", verticalAlign: "top" }}>:</td>
              <td style={{ width: "auto", padding: "2px 0", verticalAlign: "top" }}>-</td>
              <td style={{ width: "auto", padding: "2px 0", verticalAlign: "top" }}></td>
            </tr>
            {tampilkanPerihal ? (
              <tr>
                <td style={{ width: "85px", padding: "2px 0", verticalAlign: "top" }}>Perihal</td>
                <td style={{ width: "15px", padding: "2px 0", textAlign: "center", verticalAlign: "top" }}>:</td>
                <td style={{ width: "auto", padding: "2px 0", verticalAlign: "top" }}>{perihal || "Perihal surat"}</td>
                <td style={{ width: "auto", padding: "2px 0", verticalAlign: "top" }}></td>
              </tr>
            ) : null}
          </tbody>
        </table>

        <div className="paper-address">
          <div>Kepada Yth.</div>
          {(tujuan.length ? tujuan : ["Tujuan surat"]).map((baris, index) => (
            <div key={`${baris}-${index}`}>{baris}</div>
          ))}
          <div>di tempat</div>
        </div>

        <div className="paper-body" style={{...gayaBadan(f), whiteSpace: "pre-line"}}>
          {paragraf.length === 0 ? <p style={gayaParagraf(f)}>Badan surat akan tampil di sini.</p> : null}
          {paragrafSiap(paragraf, f).map((isi, index) => (
            <p key={index} style={{...gayaParagraf(f), whiteSpace: "pre-line"}}>
              {isi}
            </p>
          ))}
        </div>

        {pejabat ? (
          <div className="paper-sign" style={{ textAlign: "center" }}>
            <div>{pejabat.jabatan}</div>
            <div
              ref={mediaRef}
              className="paper-sign-media"
              style={{ position: "relative", height: "26mm", marginTop: "4mm", width: "100%", marginLeft: "auto", marginRight: "auto" }}
            >
              {pejabat.stempelPath ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  className="stamp"
                  src={`/api/berkas/${pejabat.stempelPath}`}
                  alt="Stempel"
                  onPointerDown={(e) => mulaiDrag("stempel", e)}
                  style={{
                    position: "absolute",
                    left: 0,
                    top: 0,
                    maxWidth: "42mm",
                    maxHeight: "42mm",
                    width: "40mm",
                    height: "auto",
                    opacity: 0.85,
                    zIndex: 1,
                    transform: `translate(${f.stempelX}mm, ${f.stempelY}mm)`,
                    cursor: draggable ? "grab" : "default",
                    touchAction: "none",
                    userSelect: "none",
                  }}
                />
              ) : null}
              {pejabat.ttdPath ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  className="ttd"
                  src={`/api/berkas/${pejabat.ttdPath}`}
                  alt={`Tanda tangan ${pejabat.nama}`}
                  onPointerDown={(e) => mulaiDrag("ttd", e)}
                  style={{
                    position: "absolute",
                    right: 0,
                    top: "4mm",
                    maxWidth: "52mm",
                    maxHeight: "24mm",
                    width: "50mm",
                    height: "auto",
                    zIndex: 2,
                    transform: `translate(${f.ttdX}mm, ${f.stempelY}mm)`,
                    cursor: draggable ? "grab" : "default",
                    touchAction: "none",
                    userSelect: "none",
                  }}
                />
              ) : null}
            </div>
            <div style={{ marginTop: "2mm", textAlign: "center" }}>
              <u><strong>{pejabat.nama}</strong></u>
            </div>
            <div style={{ marginTop: "4px", textAlign: "center" }}>
              NBM. : {pejabat.nomorInduk ?? ""}
            </div>
            {draggable ? (
              <p className="hint" style={{ fontSize: "9pt", marginTop: 6, textAlign: "center" }}>
                Geser stempel atau tanda tangan langsung pada pratinjau. Posisi tersimpan otomatis.
              </p>
            ) : null}
          </div>
        ) : null}
        </div>
      </article>
    </div>
  );
}
