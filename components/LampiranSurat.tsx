"use client";

import { useEffect, useState } from "react";
import { hapusLampiranSurat } from "@/lib/actions";

export type LampiranSuratItem = {
  id: number;
  namaAsli: string;
  tipe: string;
  sumberNomor: string | null;
  href: string;
};

export function LampiranSurat({
  items,
  bolehHapus,
}: {
  items: LampiranSuratItem[];
  bolehHapus: boolean;
}) {
  const [pratinjau, setPratinjau] = useState<LampiranSuratItem | null>(null);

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
                  <span className="chip">{item.sumberNomor ? "Surat arsip" : item.tipe}</span>
                  {item.sumberNomor ? (
                    <span className="cell-sub">dari {item.sumberNomor}</span>
                  ) : null}
                </div>
              </div>
              <div className="row" style={{ gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
                <button className="btn btn-sm btn-primary" type="button" onClick={() => setPratinjau(item)}>
                  Pratinjau
                </button>
                <a className="btn btn-sm" href={item.href} target="_blank" rel="noreferrer">
                  Buka
                </a>
                {bolehHapus ? (
                  <form action={hapusLampiranSurat}>
                    <input type="hidden" name="id" value={item.id} />
                    <button className="btn btn-sm btn-ghost" type="submit">
                      Hapus
                    </button>
                  </form>
                ) : null}
              </div>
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
                  {pratinjau.sumberNomor ? `Surat arsip · ${pratinjau.sumberNomor}` : pratinjau.tipe}
                </div>
              </div>
              <div className="row" style={{ gap: 6 }}>
                <a
                  className="btn btn-sm"
                  href={pratinjau.href}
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
                  src={pratinjau.href}
                  title={`Pratinjau ${pratinjau.namaAsli}`}
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  className="preview-image"
                  src={pratinjau.href}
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
