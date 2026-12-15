/**
 * Validasi berkas unggahan di server. Jangan hanya bergantung pada atribut
 * `accept` di browser atau header Content-Type dari klien.
 * Tipe sebenarnya ditentukan dari magic bytes; ekstensi simpan juga diambil
 * dari tipe terdeteksi, bukan dari nama berkas kiriman pengguna.
 */

export const BATAS_UKURAN = {
  pdf: 15 * 1024 * 1024,
  gambar: 2 * 1024 * 1024,
} as const;

export const BATAS_JUMLAH_PDF = 20;
export const BATAS_TOTAL_PDF = 50 * 1024 * 1024;

export type JenisBerkas = keyof typeof BATAS_UKURAN;

type TipeTerdeteksi = {
  ekstensi: ".pdf" | ".png" | ".jpg" | ".webp";
  mime: "application/pdf" | "image/png" | "image/jpeg" | "image/webp";
  ekstensiDiterima: string[];
};

function deteksiTipe(data: Buffer): TipeTerdeteksi | null {
  if (data.length < 12) return null;

  if (data.subarray(0, 5).toString("latin1") === "%PDF-") {
    return { ekstensi: ".pdf", mime: "application/pdf", ekstensiDiterima: [".pdf"] };
  }
  if (
    data.length >= 8 &&
    data[0] === 0x89 &&
    data[1] === 0x50 &&
    data[2] === 0x4e &&
    data[3] === 0x47 &&
    data[4] === 0x0d &&
    data[5] === 0x0a &&
    data[6] === 0x1a &&
    data[7] === 0x0a
  ) {
    return { ekstensi: ".png", mime: "image/png", ekstensiDiterima: [".png"] };
  }
  if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) {
    return { ekstensi: ".jpg", mime: "image/jpeg", ekstensiDiterima: [".jpg", ".jpeg"] };
  }
  if (
    data.subarray(0, 4).toString("latin1") === "RIFF" &&
    data.subarray(8, 12).toString("latin1") === "WEBP"
  ) {
    return { ekstensi: ".webp", mime: "image/webp", ekstensiDiterima: [".webp"] };
  }
  return null;
}

export type HasilBerkas =
  | { ok: true; buffer: Buffer; nama: string }
  | { ok: false; galat: string };

/** Baca dan periksa satu berkas dari FormData. */
export async function periksaBerkas(
  nilai: FormDataEntryValue | null,
  jenis: JenisBerkas,
): Promise<HasilBerkas> {
  if (!(nilai instanceof File) || nilai.size === 0) {
    return { ok: false, galat: "Berkas belum dipilih" };
  }
  if (nilai.size > BATAS_UKURAN[jenis]) {
    const mb = Math.round(BATAS_UKURAN[jenis] / (1024 * 1024));
    return { ok: false, galat: `Ukuran berkas melebihi ${mb} MB` };
  }

  const buffer = Buffer.from(await nilai.arrayBuffer());
  if (buffer.length === 0 || buffer.length > BATAS_UKURAN[jenis]) {
    return { ok: false, galat: "Ukuran berkas tidak valid" };
  }

  const tipe = deteksiTipe(buffer);
  const pesanJenis = jenis === "pdf" ? "Berkas harus PDF" : "Gambar harus PNG, JPG, atau WEBP";
  if (!tipe || (jenis === "pdf" && tipe.ekstensi !== ".pdf") || (jenis === "gambar" && tipe.ekstensi === ".pdf")) {
    return { ok: false, galat: "Isi berkas tidak sesuai dengan tipenya" };
  }

  const namaKiriman = nilai.name.trim().slice(-120).toLowerCase();
  const ekstensiKiriman = namaKiriman.match(/\.[a-z0-9]+$/)?.[0] ?? "";
  if (!ekstensiKiriman || !tipe.ekstensiDiterima.includes(ekstensiKiriman)) {
    return { ok: false, galat: pesanJenis };
  }

  const mimeKiriman = (nilai.type || "").toLowerCase();
  if (mimeKiriman !== tipe.mime) {
    return { ok: false, galat: pesanJenis };
  }

  // Nama simpan kanonis: ekstensi mengikuti magic bytes yang sudah diverifikasi.
  return { ok: true, buffer, nama: `berkas${tipe.ekstensi}` };
}

/** Periksa banyak berkas PDF. Berkas yang gagal dilewati dan dicatat. */
export async function periksaBanyakPdf(
  nilai: FormDataEntryValue[],
): Promise<{ siap: Array<{ buffer: Buffer; nama: string }>; ditolak: string[] }> {
  const siap: Array<{ buffer: Buffer; nama: string }> = [];
  const ditolak: string[] = [];
  let totalUkuran = 0;

  if (nilai.length > BATAS_JUMLAH_PDF) {
    ditolak.push(`Maksimal ${BATAS_JUMLAH_PDF} berkas per unggahan`);
  }

  for (const item of nilai.slice(0, BATAS_JUMLAH_PDF)) {
    const hasil = await periksaBerkas(item, "pdf");
    if (!hasil.ok) {
      ditolak.push(hasil.galat);
      continue;
    }
    if (totalUkuran + hasil.buffer.length > BATAS_TOTAL_PDF) {
      ditolak.push("Total ukuran PDF melebihi 50 MB");
      continue;
    }
    totalUkuran += hasil.buffer.length;
    siap.push({ buffer: hasil.buffer, nama: hasil.nama });
  }
  return { siap, ditolak };
}

export function pesanBerkasDitolak(daftar: string[]): string {
  if (daftar.length === 0) return "";
  const unik = Array.from(new Set(daftar));
  return unik.join(", ");
}
