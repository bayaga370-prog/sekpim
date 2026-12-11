/**
 * Validasi berkas unggahan di server. Jangan hanya bergantung pada atribut
 * `accept` di browser: tipe isi dan ukuran diperiksa ulang di sini.
 */

export const BATAS_UKURAN = {
  pdf: 15 * 1024 * 1024,
  gambar: 2 * 1024 * 1024,
} as const;

export type JenisBerkas = keyof typeof BATAS_UKURAN;

const TIPE_IZIN: Record<JenisBerkas, string[]> = {
  pdf: ["application/pdf"],
  gambar: ["image/png", "image/jpeg", "image/webp"],
};

const EKSTENSI_IZIN: Record<JenisBerkas, string[]> = {
  pdf: [".pdf"],
  gambar: [".png", ".jpg", ".jpeg", ".webp"],
};

export type HasilBerkas =
  | { ok: true; buffer: Buffer; nama: string }
  | { ok: false; galat: string };

function punyaTanda(data: Buffer, jenis: JenisBerkas): boolean {
  if (data.length < 12) return false;
  if (jenis === "pdf") return data.subarray(0, 5).toString("latin1") === "%PDF-";
  // PNG
  if (data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47) return true;
  // JPEG
  if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return true;
  // WEBP: RIFF....WEBP
  if (data.subarray(0, 4).toString("latin1") === "RIFF" && data.subarray(8, 12).toString("latin1") === "WEBP") {
    return true;
  }
  return false;
}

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

  const nama = nilai.name.replace(/[^\w.\-() ]+/g, "_").slice(-100);
  const ekstensi = nama.toLowerCase().match(/\.[a-z0-9]+$/)?.[0] ?? "";
  const tipeCocok = TIPE_IZIN[jenis].includes(nilai.type);
  const ekstensiCocok = EKSTENSI_IZIN[jenis].includes(ekstensi);

  if (!ekstensiCocok && !tipeCocok) {
    return {
      ok: false,
      galat: jenis === "pdf" ? "Berkas harus PDF" : "Gambar harus PNG, JPG, atau WEBP",
    };
  }

  const buffer = Buffer.from(await nilai.arrayBuffer());
  if (!punyaTanda(buffer, jenis)) {
    return { ok: false, galat: "Isi berkas tidak sesuai dengan tipenya" };
  }
  return { ok: true, buffer, nama: nama || `unggahan${ekstensi}` };
}

/** Periksa banyak berkas PDF. Berkas yang gagal dilewati dan dicatat. */
export async function periksaBanyakPdf(
  nilai: FormDataEntryValue[],
): Promise<{ siap: Array<{ buffer: Buffer; nama: string }>; ditolak: string[] }> {
  const siap: Array<{ buffer: Buffer; nama: string }> = [];
  const ditolak: string[] = [];
  for (const item of nilai) {
    const hasil = await periksaBerkas(item, "pdf");
    if (hasil.ok) siap.push({ buffer: hasil.buffer, nama: hasil.nama });
    else ditolak.push(hasil.galat);
  }
  return { siap, ditolak };
}

export function pesanBerkasDitolak(daftar: string[]): string {
  if (daftar.length === 0) return "";
  const unik = Array.from(new Set(daftar));
  return unik.join(", ");
}
