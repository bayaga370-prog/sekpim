export const APP_NAMA = "Sekpim";
export const APP_UNIT = "Sekretariat Pimpinan";
/** Kota pada baris tanggal surat. Ubah sesuai lokasi instansi. */
export const KOTA_SURAT = "Pekalongan";

/** Batas keyakinan klasifikasi. Di bawah ini arsip masuk ke daftar tinjauan. */
export const AMBANG_KEYAKINAN = 0.62;

export const UKURAN_KERTAS = {
  A4: { label: "A4", lebar: 595.28, tinggi: 841.89, mm: "210mm", tinggiMm: "297mm" },
  F4: { label: "F4", lebar: 609.45, tinggi: 935.43, mm: "215mm", tinggiMm: "330mm" },
} as const;

export type Kertas = keyof typeof UKURAN_KERTAS;

export const ARAH = {
  SURAT_MASUK: "Surat masuk",
  SURAT_KELUAR: "Surat keluar",
} as const;

export const STATUS_MASUK: Record<string, string> = {
  BELUM_DIBALAS: "Belum dibalas",
  SUDAH_DIBALAS: "Sudah dibalas",
  PERLU_TINJAU: "Perlu ditinjau",
};

export const STATUS_KELUAR: Record<string, string> = {
  TERBIT: "Terbit",
  IMPOR: "Impor arsip",
};
