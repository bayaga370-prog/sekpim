/** Nilai kategori dan tipe lampiran yang aman dipakai di server maupun klien. */

export const KATEGORI_LAMPIRAN = [
  { kode: "UNDANGAN", label: "Undangan" },
  { kode: "MATERI_RAPAT", label: "Materi Rapat" },
  { kode: "NOTULEN", label: "Notulen" },
  { kode: "SK_DISPOSISI", label: "SK/Disposisi" },
  { kode: "LAINNYA", label: "Lainnya" },
] as const;

export type KategoriLampiran = (typeof KATEGORI_LAMPIRAN)[number]["kode"];

export function kategoriSah(nilai: unknown): nilai is KategoriLampiran {
  return typeof nilai === "string" && KATEGORI_LAMPIRAN.some((item) => item.kode === nilai);
}

export function labelKategori(nilai: string): string {
  return KATEGORI_LAMPIRAN.find((item) => item.kode === nilai)?.label ?? "Lainnya";
}

export const TIPE_LAMPIRAN = ["PDF", "DOCX", "GAMBAR"] as const;

export type TipeLampiran = (typeof TIPE_LAMPIRAN)[number];

export function tipeLampiranSah(nilai: unknown): nilai is TipeLampiran {
  return typeof nilai === "string" && (TIPE_LAMPIRAN as readonly string[]).includes(nilai);
}

const ANGKA_LAMPIRAN = ["nol", "satu", "dua", "tiga", "empat", "lima", "enam", "tujuh", "delapan", "sembilan", "sepuluh"];

/** Teks baris "Lampiran" di surat, misalnya "2 (dua) berkas". */
export function teksLampiran(jumlah: number): string | undefined {
  if (!Number.isFinite(jumlah) || jumlah <= 0) return undefined;
  const n = Math.floor(jumlah);
  return n <= 10 ? `${n} (${ANGKA_LAMPIRAN[n]}) berkas` : `${n} berkas`;
}

/** PDF dan gambar bisa ditampilkan langsung di penampil; DOCX hanya diunduh. */
export function bisaDipratinjau(tipe: string): boolean {
  return tipe === "PDF" || tipe === "GAMBAR";
}
