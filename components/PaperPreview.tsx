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
  lampiran,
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
  lampiran?: string;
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
  const paperRef = useRef<HTMLElement>(null);
  const signRef = useRef<HTMLDivElement>(null);
  const [totalHalaman, setTotalHalaman] = useState(1);
  const [posisiBatas, setPosisiBatas] = useState<number[]>([]);
  const [tambahanTtd, setTambahanTtd] = useState(0);
  const tinggiHalamanMm = kertas === "F4" ? 330 : 297;
  const lebarKertasMm = kertas === "F4" ? 215 : 210;
  const pxPerMm = 3.7795;
  const tinggiHalamanPx = tinggiHalamanMm * pxPerMm;
  const [drag, setDrag] = useState<{
    target: "ttd" | "stempel";
    startX: number;
    startY: number;
    baseX: number;
    baseY: number;
  } | null>(null);

  useEffect(() => {
    const paper = paperRef.current;
    if (!paper) return;

    const hitungHalaman = () => {
      const jumlah = Math.max(1, Math.ceil(paper.scrollHeight / tinggiHalamanPx));
      setTotalHalaman((sebelumnya) => (sebelumnya === jumlah ? sebelumnya : jumlah));
    };

    hitungHalaman();
    const observer = new ResizeObserver(hitungHalaman);
    observer.observe(paper);
    window.addEventListener("resize", hitungHalaman);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", hitungHalaman);
    };
  }, [tinggiHalamanPx]);

  useEffect(() => {
    const paper = paperRef.current;
    if (!paper) return;

    const hitungBatas = () => {
      const jumlahHalaman = Math.max(1, Math.ceil(paper.scrollHeight / tinggiHalamanPx));
      if (jumlahHalaman <= 1) {
        setPosisiBatas((sebelumnya) => (sebelumnya.length === 0 ? sebelumnya : []));
        return;
      }

      const paperRect = paper.getBoundingClientRect();
      const garisTeks: { top: number; bottom: number }[] = [];
      const walker = document.createTreeWalker(paper, NodeFilter.SHOW_TEXT);
      let node: Node | null;
      while ((node = walker.nextNode())) {
        if (!node.textContent?.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const rect of Array.from(range.getClientRects())) {
          if (rect.width <= 0 || rect.height <= 0) continue;
          const top = rect.top - paperRect.top;
          const bottom = rect.bottom - paperRect.top;
          if (bottom <= 0 || top >= paper.scrollHeight) continue;
          garisTeks.push({ top, bottom });
        }
      }

      const posisi: number[] = [];
      for (let halamanKe = 1; halamanKe < jumlahHalaman; halamanKe++) {
        const alami = halamanKe * tinggiHalamanPx;
        const kena = garisTeks.filter((baris) => baris.top < alami && baris.bottom > alami);
        if (kena.length === 0) {
          posisi.push(alami);
          continue;
        }
        const atasKena = Math.min(...kena.map((baris) => baris.top));
        let bawahSebelumnya = -Infinity;
        for (const baris of garisTeks) {
          if (baris.bottom <= atasKena + 0.5 && baris.bottom > bawahSebelumnya) {
            bawahSebelumnya = baris.bottom;
          }
        }
        posisi.push(
          Number.isFinite(bawahSebelumnya)
            ? (bawahSebelumnya + atasKena) / 2
            : Math.max(0, atasKena - 1),
        );
      }

      setPosisiBatas((sebelumnya) =>
        sebelumnya.length === posisi.length && sebelumnya.every((nilai, i) => Math.abs(nilai - posisi[i]) < 0.5)
          ? sebelumnya
          : posisi,
      );
    };

    hitungBatas();
    const observer = new ResizeObserver(hitungBatas);
    observer.observe(paper);
    window.addEventListener("resize", hitungBatas);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", hitungBatas);
    };
  }, [tinggiHalamanPx, totalHalaman, tambahanTtd]);

  useEffect(() => {
    const paper = paperRef.current;
    if (!paper) return;

    const sesuaikanTandaTangan = () => {
      const sign = signRef.current;
      if (!sign) {
        setTambahanTtd((sebelumnya) => (sebelumnya === 0 ? sebelumnya : 0));
        return;
      }
      const paperRect = paper.getBoundingClientRect();
      const signRect = sign.getBoundingClientRect();
      const dasarAtas = signRect.top - paperRect.top - tambahanTtd;
      const batasHalaman = (Math.floor(dasarAtas / tinggiHalamanPx) + 1) * tinggiHalamanPx;
      let tambahan = 0;
      if (dasarAtas + signRect.height > batasHalaman) {
        tambahan = Math.max(0, batasHalaman + 16 * pxPerMm - dasarAtas);
      }
      setTambahanTtd((sebelumnya) => (Math.abs(sebelumnya - tambahan) < 0.5 ? sebelumnya : tambahan));
    };

    sesuaikanTandaTangan();
    const observer = new ResizeObserver(sesuaikanTandaTangan);
    observer.observe(paper);
    window.addEventListener("resize", sesuaikanTandaTangan);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", sesuaikanTandaTangan);
    };
  }, [tinggiHalamanPx, tambahanTtd, pxPerMm]);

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
      {totalHalaman > 1 ? (
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 8 }}>
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              padding: "4px 12px",
              borderRadius: 999,
              background: "#342C76",
              color: "#ffffff",
              fontSize: 12,
              fontWeight: 600,
              lineHeight: 1.4,
            }}
          >
            {totalHalaman} halaman
          </span>
        </div>
      ) : null}
      <div style={{ position: "relative", width: `${lebarKertasMm}mm`, margin: "0 auto" }}>
      <article
        ref={paperRef}
        className={`paper ${kertas === "F4" ? "f4" : ""}`}
        aria-label="Pratinjau surat"
        style={{
          position: "relative",
          width: "100%",
          height: "auto",
          minHeight: `${tinggiHalamanMm}mm`,
        }}
      >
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
              <td style={{ width: "auto", padding: "2px 0", textAlign: "right", verticalAlign: "top", whiteSpace: "nowrap" }}>{kota}, {formatTanggal(tanggal)}</td>
            </tr>
            <tr>
              <td style={{ width: "85px", padding: "2px 0", verticalAlign: "top" }}>Lampiran</td>
              <td style={{ width: "15px", padding: "2px 0", textAlign: "center", verticalAlign: "top" }}>:</td>
              <td style={{ width: "auto", padding: "2px 0", verticalAlign: "top" }}>{lampiran || "-"}</td>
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

        <div className="paper-body" style={{...gayaBadan(f), whiteSpace: "pre-wrap"}}>
          {paragraf.length === 0 ? <p style={{...gayaParagraf(f), whiteSpace: "pre-wrap"}}>Badan surat akan tampil di sini.</p> : null}
          {paragrafSiap(paragraf, f).map((isi, index) => (
            <p key={index} style={{...gayaParagraf(f), whiteSpace: "pre-wrap"}}>
              {isi}
            </p>
          ))}
        </div>

        {pejabat ? (
          <div
            ref={signRef}
            className="paper-sign"
            style={{ textAlign: "center", breakInside: "avoid", marginTop: `calc(6mm + ${tambahanTtd}px)` }}
          >
            <div>{pejabat.jabatan}</div>
            <div
              ref={mediaRef}
              className="paper-sign-media"
              style={{ position: "relative", height: "42mm", marginTop: "4mm", width: "100%", marginLeft: "auto", marginRight: "auto" }}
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
                    transform: `translate(${f.ttdX}mm, ${f.ttdY}mm)`,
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
      {totalHalaman > 1 ? (
        <div
          aria-hidden="true"
          style={{ position: "absolute", inset: 0, pointerEvents: "none", zIndex: 5 }}
        >
          {Array.from({ length: totalHalaman - 1 }, (_, index) => {
            const halamanKe = index + 1;
            return (
              <div
                key={halamanKe}
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  top: posisiBatas[index] ?? halamanKe * tinggiHalamanPx,
                  borderTop: "2px dashed #b42318",
                }}
              >
                <span
                  style={{
                    position: "absolute",
                    left: 4,
                    top: -22,
                    width: 58,
                    fontSize: 8,
                    fontWeight: 600,
                    color: "#b42318",
                    lineHeight: 1.2,
                  }}
                >
                  ▲ Akhir Halaman {halamanKe}
                </span>
                <span
                  style={{
                    position: "absolute",
                    right: 4,
                    top: 4,
                    width: 58,
                    fontSize: 8,
                    fontWeight: 600,
                    color: "#b42318",
                    lineHeight: 1.2,
                    textAlign: "right",
                  }}
                >
                  ▼ Awal Halaman {halamanKe + 1}
                </span>
              </div>
            );
          })}
        </div>
      ) : null}
      </div>
    </div>
  );
}
