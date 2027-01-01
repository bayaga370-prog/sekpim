"use client";

import { useEffect, useMemo, useState } from "react";
import { FileText, RotateCcw } from "lucide-react";
import { PaperPreview, type KopTampil, type PejabatTampil } from "@/components/PaperPreview";
import { terbitkanSurat } from "@/lib/actions";
import { ekstrakVariabel, isiVariabel } from "@/lib/template";
import { FORMAT_DEFAULT, type FormatSurat } from "@/lib/formatSurat";
import { teksLampiran } from "@/lib/kategori";

export type JenisOpsi = {
  id: number;
  nama: string;
  kode: string;
  dasar: string;
  kopId: number | null;
  ttdId: number | null;
};

export type KopOpsi = KopTampil & { id: number; namaUnit: string; isDefault: boolean };
export type TtdOpsi = PejabatTampil & { id: number };
export type MasukOpsi = {
  id: number;
  nomor: string;
  tanggal: string;
  pengirim: string;
  perihal: string;
  jenisId: number | null;
  ringkasan: string | null;
};

function tanggalDariInput(nilai: string): Date {
  const [tahun, bulan, hari] = nilai.split("-").map(Number);
  if (!tahun || !bulan || !hari) return new Date();
  return new Date(tahun, bulan - 1, hari);
}

function teksReferensi(masuk: MasukOpsi): string {
  return `surat Nomor ${masuk.nomor} tanggal ${masuk.tanggal} dari ${masuk.pengirim} perihal ${masuk.perihal}`;
}

function sisipReferensi(teks: string, referensi: string): string {
  const paragraf = teks.split(/\n\s*\n/);
  const kalimat = `Menindaklanjuti ${referensi}, dengan ini kami sampaikan hal berikut.`;
  if (paragraf.length === 0) return kalimat;
  return [paragraf[0], kalimat, ...paragraf.slice(1)].join("\n\n");
}

export function FormSurat({
  jenis,
  kops,
  ttids,
  masuk,
  suratLama,
  nomorPratinjau,
  awal,
}: {
  jenis: JenisOpsi[];
  kops: KopOpsi[];
  ttids: TtdOpsi[];
  masuk: MasukOpsi[];
  suratLama: { id: number; nomor: string; perihal: string }[];
  nomorPratinjau: Record<string, string>;
  awal: {
    jenisId?: number;
    masukId?: number;
    dasarOverride?: string;
    tanggal: string;
    kota: string;
  };
}) {
  const jenisAwal = jenis.find((j) => j.id === awal.jenisId) ?? jenis[0];
  const masukAwal = masuk.find((m) => m.id === awal.masukId);
  const [jenisId, setJenisId] = useState(jenisAwal?.id ?? 0);
  const [kopId, setKopId] = useState(jenisAwal?.kopId ?? kops[0]?.id ?? 0);
  const [ttdId, setTtdId] = useState(jenisAwal?.ttdId ?? ttids[0]?.id ?? 0);
  const [kertas, setKertas] = useState<"A4" | "F4">("A4");
  const [tanggal, setTanggal] = useState(awal.tanggal);
  const [masukId, setMasukId] = useState(awal.masukId ?? 0);
  const [tujuan, setTujuan] = useState(masukAwal?.pengirim ?? "");
  const [perihal, setPerihal] = useState(masukAwal ? `Balasan ${masukAwal.perihal}` : "");
  const [nilai, setNilai] = useState<Record<string, string>>(
    masukAwal ? { referensi: teksReferensi(masukAwal) } : {},
  );
  const [manual, setManual] = useState<string | null>(null);
  const [sunting, setSunting] = useState(false);
  const [format, setFormat] = useState<FormatSurat>(FORMAT_DEFAULT);
  const [berkasLampiran, setBerkasLampiran] = useState<File[]>([]);
  const [pilihSurat, setPilihSurat] = useState<number[]>([]);
  const [cariSurat, setCariSurat] = useState("");
  const [hasilCari, setHasilCari] = useState<{ id: number; nomor: string; perihal: string }[]>([]);
  const [infoSurat, setInfoSurat] = useState<Record<number, { nomor: string; perihal: string }>>(() =>
    Object.fromEntries(suratLama.map((s) => [s.id, { nomor: s.nomor, perihal: s.perihal }])),
  );
  const jumlahLampiran = berkasLampiran.length + pilihSurat.length;

  useEffect(() => {
    const q = cariSurat.trim();
    if (q.length < 2) {
      setHasilCari([]);
      return;
    }
    let batal = false;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/surat/cari?q=${encodeURIComponent(q)}`);
        if (!res.ok) return;
        const data = (await res.json()) as { hasil: { id: number; nomor: string; perihal: string }[] };
        if (batal) return;
        setHasilCari(data.hasil);
        setInfoSurat((lama) => ({
          ...lama,
          ...Object.fromEntries(data.hasil.map((s) => [s.id, { nomor: s.nomor, perihal: s.perihal }])),
        }));
      } catch {
        // Biarkan pilihan sebelumnya tetap ada saat pencarian gagal.
      }
    }, 300);
    return () => {
      batal = true;
      clearTimeout(timer);
    };
  }, [cariSurat]);

  const opsiSurat = useMemo(() => {
    const q = cariSurat.trim().toLowerCase();
    const peta = new Map<number, { id: number; nomor: string; perihal: string }>();
    const awal = q
      ? suratLama.filter(
          (s) => s.nomor.toLowerCase().includes(q) || s.perihal.toLowerCase().includes(q),
        )
      : suratLama;
    for (const s of awal) peta.set(s.id, s);
    if (q.length >= 2) for (const s of hasilCari) peta.set(s.id, s);
    for (const id of pilihSurat) {
      const info = infoSurat[id];
      if (!peta.has(id) && info) peta.set(id, { id, ...info });
    }
    return Array.from(peta.values());
  }, [cariSurat, suratLama, hasilCari, pilihSurat, infoSurat]);

  const jenisAktif = jenis.find((j) => j.id === jenisId) ?? jenis[0];
  const masukAktif = masuk.find((m) => m.id === masukId);

  const dasar = useMemo(() => {
    if (awal.dasarOverride && jenisAktif && awal.jenisId === jenisAktif.id) return awal.dasarOverride;
    return jenisAktif?.dasar ?? "";
  }, [awal.dasarOverride, awal.jenisId, jenisAktif]);

  const variabel = useMemo(() => ekstrakVariabel(dasar), [dasar]);
  const referensi = masukAktif ? teksReferensi(masukAktif) : "";
  const nilaiEfektif = useMemo(
    () => ({ ...nilai, referensi: nilai.referensi || referensi, tujuan, perihal }),
    [nilai, referensi, tujuan, perihal],
  );

  const bodyOtomatis = useMemo(() => isiVariabel(dasar, nilaiEfektif), [dasar, nilaiEfektif]);
  const body = useMemo(() => {
    if (manual !== null) return manual;
    if (!referensi) return bodyOtomatis;
    if (variabel.some((v) => v.key === "referensi")) return bodyOtomatis;
    return sisipReferensi(bodyOtomatis, referensi);
  }, [manual, referensi, bodyOtomatis, variabel]);

    const paragraf = useMemo(() => {
    const hasil = body
      .split(/\n\s*\n/)
      .map((p) => p.replace(/^\n+|\n+$/g, ""))
      .filter((p) => p.trim().length > 0);
    while (hasil.length > 0 && /^hormat kami[,.]?$/i.test(hasil[hasil.length - 1].trim())) hasil.pop();
    return hasil;
  }, [body]);

  const kop = kops.find((k) => k.id === kopId) ?? null;
  const pejabat = ttids.find((t) => t.id === ttdId) ?? null;
  const variabelTampil = variabel.filter((v) => v.key !== "perihal" && v.key !== "tujuan");

  function gantiJenis(id: number) {
    const berikut = jenis.find((j) => j.id === id);
    setJenisId(id);
    setKopId(berikut?.kopId ?? kops[0]?.id ?? 0);
    setTtdId(berikut?.ttdId ?? ttids[0]?.id ?? 0);
    setNilai(masukAktif ? { referensi: teksReferensi(masukAktif) } : {});
    setManual(null);
    setPerihal(masukAktif ? `Balasan ${masukAktif.perihal}` : "");
  }

  function pilihMasuk(id: number) {
    setMasukId(id);
    setManual(null);
    const surat = masuk.find((m) => m.id === id);
    if (!surat) {
      setNilai((lama) => ({ ...lama, referensi: "" }));
      return;
    }
    setNilai((lama) => ({ ...lama, referensi: teksReferensi(surat) }));
    if (!tujuan.trim()) setTujuan(surat.pengirim);
    if (!perihal.trim() || jenisAktif?.nama === perihal) setPerihal(`Balasan ${surat.perihal}`);
  }

  return (
    <div className="split-view">
      <form action={terbitkanSurat} className="stack" id="form-surat">
        <section className="panel">
          <div className="panel-head">
            <h2 className="panel-title">Isi surat</h2>
            <span className="panel-meta">Nomor otomatis saat terbit</span>
          </div>
          <div className="panel-body stack">
            <div className="field">
              <label className="label" htmlFor="jenisSuratId">
                Jenis surat
              </label>
              <select
                className="select"
                id="jenisSuratId"
                name="jenisSuratId"
                value={jenisId}
                onChange={(e) => gantiJenis(Number(e.target.value))}
                required
              >
                {jenis.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.nama} ({j.kode})
                  </option>
                ))}
              </select>
              <p className="hint">
                Bobot badan surat diambil dari acuan terakhir jenis ini. Nomor pratinjau:{" "}
                <span className="mono">{nomorPratinjau[String(jenisId)] ?? "-"}</span>
              </p>
            </div>

            <div className="field">
              <label className="label" htmlFor="masukId">
                Balas surat masuk (opsional)
              </label>
              <select
                className="select"
                id="masukId"
                name="masukId"
                value={masukId}
                onChange={(e) => pilihMasuk(Number(e.target.value))}
              >
                <option value={0}>Tidak membalas surat masuk</option>
                {masuk.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nomor} · {m.pengirim} · {m.perihal}
                  </option>
                ))}
              </select>
              {masukAktif ? (
                <p className="hint">
                  Referensi dipakai: {referensi}. Surat masuk ditandai sudah dibalas saat surat ini terbit.
                </p>
              ) : null}
            </div>

            <div className="form-grid">
              <div className="field">
                <label className="label" htmlFor="tanggal">
                  Tanggal surat
                </label>
                <input
                  className="input"
                  id="tanggal"
                  name="tanggal"
                  type="date"
                  value={tanggal}
                  onChange={(e) => setTanggal(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="kertas">
                  Ukuran kertas
                </label>
                <select
                  className="select"
                  id="kertas"
                  name="kertas"
                  value={kertas}
                  onChange={(e) => setKertas(e.target.value === "F4" ? "F4" : "A4")}
                >
                  <option value="A4">A4 (210 x 297 mm)</option>
                  <option value="F4">F4 (215 x 330 mm)</option>
                </select>
              </div>
            </div>

            <div className="field">
              <label className="label" htmlFor="tujuan">
                Tujuan surat
              </label>
              <textarea
                className="textarea"
                id="tujuan"
                name="tujuan"
                value={tujuan}
                onChange={(e) => setTujuan(e.target.value)}
                rows={2}
                placeholder="Satu penerima per baris"
                style={{ minHeight: 76 }}
                required
              />
            </div>

            <div className="field">
              <label className="label" htmlFor="perihal">
                Perihal
              </label>
              <input
                className="input"
                id="perihal"
                name="perihal"
                value={perihal}
                onChange={(e) => setPerihal(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label className="label" htmlFor="lampiran">
                Lampiran (opsional)
              </label>
              <input
                className="input"
                id="lampiran"
                name="lampiran"
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
                multiple
                onChange={(e) => setBerkasLampiran(Array.from(e.target.files ?? []))}
              />
              <p className="hint">
                PDF atau gambar. Maksimal 10 berkas sekali unggah. Lampiran digabung ke PDF surat sesudah
                halaman surat.
              </p>
              {berkasLampiran.length > 0 ? (
                <p className="hint">Terpilih: {berkasLampiran.map((b) => b.name).join(", ")}</p>
              ) : null}
            </div>

            {suratLama.length > 0 ? (
              <div className="field">
                <label className="label" htmlFor="cariSurat">
                  Lampirkan surat yang sudah ada (opsional)
                </label>
                <input
                  className="input"
                  id="cariSurat"
                  type="search"
                  value={cariSurat}
                  onChange={(e) => setCariSurat(e.target.value)}
                  placeholder="Cari nomor atau perihal surat"
                  autoComplete="off"
                />
                <select
                  className="select"
                  id="lampiranSurat"
                  name="lampiranSurat"
                  multiple
                  size={4}
                  value={pilihSurat.map(String)}
                  onChange={(e) =>
                    setPilihSurat(Array.from(e.target.selectedOptions).map((o) => Number(o.value)))
                  }
                >
                  {opsiSurat.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nomor} · {s.perihal}
                    </option>
                  ))}
                </select>
                <p className="hint">
                  Ketik untuk mencari surat lama. Tekan Ctrl (atau Cmd) untuk memilih lebih dari satu.
                  PDF surat terpilih ikut digabung ke PDF surat ini.
                </p>
              </div>
            ) : null}

            <div className="stack-sm">
              <div className="field">
                <label className="label" htmlFor="kopId">
                  Kop surat
                </label>
                <select
                  className="select"
                  id="kopId"
                  name="kopId"
                  value={kopId}
                  onChange={(e) => setKopId(Number(e.target.value))}
                >
                  {kops.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.namaUnit}
                      {k.isDefault ? " (Default)" : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label className="label" htmlFor="ttdId">
                  Penandatangan
                </label>
                <select
                  className="select"
                  id="ttdId"
                  name="ttdId"
                  value={ttdId}
                  onChange={(e) => setTtdId(Number(e.target.value))}
                >
                  {ttids.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nama} - {t.jabatan}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <details className="disclosure">
              <summary>Pengaturan lanjutan tampilan surat</summary>
              <div className="stack-sm" style={{ paddingBottom: 10 }}>
                <div className="form-grid">
                  <div className="field">
                    <label className="label" htmlFor="format-font">
                      Jenis huruf
                    </label>
                    <select
                      className="select"
                      id="format-font"
                      value={format.fontFamily}
                      onChange={(e) =>
                        setFormat((lama) => ({ ...lama, fontFamily: e.target.value as FormatSurat["fontFamily"] }))
                      }
                    >
                      <option value="Arial">Arial</option>
                      <option value="Times New Roman">Times New Roman</option>
                      <option value="Helvetica">Helvetica</option>
                      <option value="Courier New">Courier New</option>
                    </select>
                  </div>
                  <div className="field">
                    <label className="label" htmlFor="format-size">
                      Ukuran huruf (pt)
                    </label>
                    <input
                      className="input"
                      id="format-size"
                      type="number"
                      min={9}
                      max={14}
                      step={0.5}
                      value={format.fontSize}
                      onChange={(e) =>
                        setFormat((lama) => ({ ...lama, fontSize: Number(e.target.value) || lama.fontSize }))
                      }
                    />
                  </div>
                  <div className="field">
                    <label className="label" htmlFor="format-line">
                      Spasi baris
                    </label>
                    <select
                      className="select"
                      id="format-line"
                      value={String(format.lineSpacing)}
                      onChange={(e) => setFormat((lama) => ({ ...lama, lineSpacing: Number(e.target.value) }))}
                    >
                      <option value="1">1,0</option>
                      <option value="1.15">1,15</option>
                      <option value="1.5">1,5</option>
                      <option value="2">2,0</option>
                    </select>
                  </div>
                  <div className="field">
                    <label className="label" htmlFor="format-paragraph">
                      Jarak antar paragraf (pt)
                    </label>
                    <select
                      className="select"
                      id="format-paragraph"
                      value={String(format.paragraphSpacing)}
                      onChange={(e) => setFormat((lama) => ({ ...lama, paragraphSpacing: Number(e.target.value) }))}
                    >
                      <option value="0">0</option>
                      <option value="6">6</option>
                      <option value="10">10</option>
                      <option value="12">12</option>
                      <option value="18">18</option>
                    </select>
                  </div>
                </div>
                <div className="row" style={{ flexWrap: "wrap", gap: 14 }}>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={format.bold}
                      onChange={(e) => setFormat((lama) => ({ ...lama, bold: e.target.checked }))}
                    />{" "}
                    Tebal
                  </label>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={format.italic}
                      onChange={(e) => setFormat((lama) => ({ ...lama, italic: e.target.checked }))}
                    />{" "}
                    Miring
                  </label>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={format.underline}
                      onChange={(e) => setFormat((lama) => ({ ...lama, underline: e.target.checked }))}
                    />{" "}
                    Garis bawah
                  </label>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={format.numbering}
                      onChange={(e) => setFormat((lama) => ({ ...lama, numbering: e.target.checked }))}
                    />{" "}
                    Nomori paragraf
                  </label>
                </div>
                <div className="form-grid">
                  <div className="field">
                    <label className="label">Geser tanda tangan (mm)</label>
                    <div className="row" style={{ gap: 6 }}>
                      <input
                        className="input"
                        type="number"
                        step={1}
                        value={format.ttdX}
                        onChange={(e) => setFormat((lama) => ({ ...lama, ttdX: Number(e.target.value) || 0 }))}
                        placeholder="X"
                      />
                      <input
                        className="input"
                        type="number"
                        step={1}
                        value={format.ttdY}
                        onChange={(e) => setFormat((lama) => ({ ...lama, ttdY: Number(e.target.value) || 0 }))}
                        placeholder="Y"
                      />
                    </div>
                  </div>
                  <div className="field">
                    <label className="label">Geser stempel (mm)</label>
                    <div className="row" style={{ gap: 6 }}>
                      <input
                        className="input"
                        type="number"
                        step={1}
                        value={format.stempelX}
                        onChange={(e) => setFormat((lama) => ({ ...lama, stempelX: Number(e.target.value) || 0 }))}
                        placeholder="X"
                      />
                      <input
                        className="input"
                        type="number"
                        step={1}
                        value={format.stempelY}
                        onChange={(e) => setFormat((lama) => ({ ...lama, stempelY: Number(e.target.value) || 0 }))}
                        placeholder="Y"
                      />
                    </div>
                  </div>
                </div>
                <p className="hint">
                  Pengaturan ini dipakai di pratinjau, PDF, dan DOCX surat ini. Surat lama tetap memakai
                  pengaturannya sendiri.
                </p>
              </div>
            </details>

            {variabelTampil.length > 0 ? (
              <>
                <div className="rule-label">Poin perubahan</div>
                <div className="stack-sm">
                  {variabelTampil.map((v) => (
                    <div className="field" key={v.key}>
                      <label className="label" htmlFor={`var-${v.key}`}>
                        {v.label}
                      </label>
                      {v.multiline ? (
                        <textarea
                          className="textarea"
                          id={`var-${v.key}`}
                          rows={3}
                          value={nilai[v.key] ?? ""}
                          onChange={(e) => setNilai((lama) => ({ ...lama, [v.key]: e.target.value }))}
                        />
                      ) : (
                        <input
                          className="input"
                          id={`var-${v.key}`}
                          type="text"
                          value={nilai[v.key] ?? ""}
                          onChange={(e) => setNilai((lama) => ({ ...lama, [v.key]: e.target.value }))}
                          required={v.key !== "referensi"}
                        />
                      )}
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="hint">
                Acuan jenis ini belum memakai variabel. Tulis badan surat langsung, atau tambahkan penanda
                seperti {"{{tanggal_kegiatan}}"} di halaman Jenis surat.
              </p>
            )}

            <div className="row-between">
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setSunting((s) => !s)}
              >
                <FileText size={14} strokeWidth={1.5} aria-hidden />
                {sunting ? "Tutup suntingan" : "Sunting badan surat"}
              </button>
              {manual !== null ? (
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={() => setManual(null)}
                >
                  <RotateCcw size={14} strokeWidth={1.5} aria-hidden />
                  Susun ulang dari acuan
                </button>
              ) : null}
            </div>

            {sunting ? (
              <div className="field">
                <label className="label" htmlFor="body-editor">
                  Badan surat final
                </label>
                <textarea
                  className="textarea"
                  id="body-editor"
                  rows={14}
                  value={body}
                  onChange={(e) => setManual(e.target.value)}
                />
                <p className="hint">Pisahkan paragraf dengan satu baris kosong.</p>
              </div>
            ) : null}

            <details className="disclosure">
              <summary>Lihat acuan teks (rolling base)</summary>
              <pre className="template-preview">{dasar || "Acuan kosong."}</pre>
            </details>
          </div>
        </section>

        <div className="row-between">
          <p className="hint" style={{ maxWidth: "34ch" }}>
            Nomor, tanggal, kop, dan penandatangan dirakit otomatis. PDF dan DOCX dibuat setelah terbit.
          </p>
          <button className="btn btn-primary" type="submit" disabled={!jenisId || !body.trim()}>
            Terbitkan surat
          </button>
        </div>

        <input type="hidden" name="body" value={body} />
        <input type="hidden" name="variabel" value={JSON.stringify(nilaiEfektif)} />
        <input type="hidden" name="format" value={JSON.stringify(format)} />
      </form>

      <div className="stack">
        <div className="panel">
          <div className="panel-head">
            <h2 className="panel-title">Pratinjau</h2>
            <span className="panel-meta">
              {kertas} · {perihal || "Tanpa perihal"}
            </span>
          </div>
          <div className="paper-scroll paper-fit">
            <PaperPreview
              kop={kop}
              pejabat={pejabat}
              kota={awal.kota}
              nomor={nomorPratinjau[String(jenisId)] ?? ""}
              tanggal={tanggalDariInput(tanggal)}
              lampiran={teksLampiran(jumlahLampiran)}
              perihal={perihal}
              tujuan={tujuan.split("\n").map((t) => t.trim()).filter(Boolean)}
              paragraf={paragraf}
              kertas={kertas}
              draft
              format={format}
              draggable
              onPosisiChange={(patch) => setFormat((lama) => ({ ...lama, ...patch }))}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
