"use client";

import { useEffect, useState } from "react";
import { hapusLampiranAgenda, ubahKategoriLampiran } from "@/lib/actions";
import { KATEGORI_LAMPIRAN, bisaDipratinjau, labelKategori } from "@/lib/kategori";

export type LampiranAgendaItem = {
  id: number;
  namaAsli: string;
  path: string;
  tipe: string;
  kategori: string;
  ukuran: number;
  tanggal: string;
  cuplikan: string | null;
};

function formatUkuran(byte: number): string {
  if (byte >= 1024 * 1024) return `${(byte / (1024 * 1024)).toFixed(1)} MB`;
  if (byte >= 1024) return `${Math.round(byte / 1024)} KB`;
  return `${byte} B`;
}

function urlBerkas(path: string): string {
  return `/api/berkas/${path
    .split("/")
    .map((bagian) => encodeURIComponent(bagian))
    .join("/")}`;
}

export function LampiranAgenda({
  items,
  bolehHapus,
}: {
  items: LampiranAgendaItem[];
  bolehHapus: boolean;
}) {
  const [pratinjau, setPratinjau] = useState<LampiranAgendaItem | null>(null);

  useEffect(() => {
    if (!pratinjau) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPratinjau(null);
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [pratinjau]);

  if (items.length === 0) {
    return (
      <div className="panel-body">
        <p className="hint">Belum ada lampiran. Unggah PDF, DOCX, atau foto undangan/notulen lewat formulir di atas.</p>
      </div>
    );
  }

  return (
    <>
      <div className="list">
        {items.map((item) => (
          <div key={item.id} className="lampiran-item">
            <div className="row-between" style={{ alignItems: "flex-start", gap: 14 }}>
              <div style={{ minWidth: 0 }}>
                <div className="list-title" style={{ overflowWrap: "anywhere" }}>
                  {item.namaAsli}
                </div>
                <div className="row" style={{ gap: 6, flexWrap: "wrap", marginTop: 6 }}>
                  <span className="chip">{item.tipe}</span>
                  <span className="chip">{labelKategori(item.kategori)}</span>
                  <span className="chip">{formatUkuran(item.ukuran)}</span>
                  <span className="status" data-tone={item.cuplikan ? "ok" : "warn"}>
                    {item.cuplikan ? "Teks terindeks" : "Belum ada teks"}
                  </span>
                  <span className="cell-sub">{item.tanggal}</span>
                </div>
                {item.cuplikan ? (
                  <p className="hint" style={{ marginTop: 8, overflowWrap: "anywhere" }}>
                    {item.cuplikan}
                  </p>
                ) : null}
              </div>
              <div className="row" style={{ gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
                {bisaDipratinjau(item.tipe) ? (
                  <button className="btn btn-sm btn-primary" type="button" onClick={() => setPratinjau(item)}>
                    Pratinjau
                  </button>
                ) : null}
                <a
                  className="btn btn-sm"
                  href={urlBerkas(item.path)}
                  target="_blank"
                  rel="noreferrer"
                >
                  {item.tipe === "DOCX" ? "Unduh" : "Buka"}
                </a>
              </div>
            </div>

            <div className="lampiran-actions">
              <form action={ubahKategoriLampiran} className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                <input type="hidden" name="id" value={item.id} />
                <label className="label" htmlFor={`kategori-${item.id}`}>
                  Kategori
                </label>
                <select
                  className="select"
                  id={`kategori-${item.id}`}
                  name="kategori"
                  defaultValue={item.kategori}
                  style={{ width: 170, padding: "5px 8px", fontSize: 12.5 }}
                >
                  {KATEGORI_LAMPIRAN.map((k) => (
                    <option key={k.kode} value={k.kode}>
                      {k.label}
                    </option>
                  ))}
                </select>
                <button className="btn btn-sm btn-ghost" type="submit">
                  Ubah
                </button>
              </form>
              {bolehHapus ? (
                <form action={hapusLampiranAgenda}>
                  <input type="hidden" name="id" value={item.id} />
                  <button className="btn btn-sm btn-ghost" type="submit">
                    Hapus
                  </button>
                </form>
              ) : null}
            </div>
          </div>
        ))}
      </div>

      {pratinjau ? (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setPratinjau(null);
          }}
        >
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-label={`Pratinjau ${pratinjau.namaAsli}`}
          >
            <div className="modal-head">
              <div style={{ minWidth: 0 }}>
                <div className="list-title" style={{ overflowWrap: "anywhere" }}>
                  {pratinjau.namaAsli}
                </div>
                <div className="list-meta">
                  {pratinjau.tipe} · {labelKategori(pratinjau.kategori)}
                </div>
              </div>
              <div className="row" style={{ gap: 6 }}>
                <a
                  className="btn btn-sm"
                  href={urlBerkas(pratinjau.path)}
                  target="_blank"
                  rel="noreferrer"
                >
                  Buka tab baru
                </a>
                <button className="btn btn-sm btn-ghost" type="button" onClick={() => setPratinjau(null)}>
                  Tutup
                </button>
              </div>
            </div>
            <div className="modal-body">
              {pratinjau.tipe === "PDF" ? (
                <iframe
                  className="preview-frame"
                  src={urlBerkas(pratinjau.path)}
                  title={`Pratinjau ${pratinjau.namaAsli}`}
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  className="preview-image"
                  src={urlBerkas(pratinjau.path)}
                  alt={`Pratinjau ${pratinjau.namaAsli}`}
                />
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
