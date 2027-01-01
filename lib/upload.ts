/**
 * Validasi berkas unggahan di server. Jangan hanya bergantung pada atribut
 * `accept` di browser atau header Content-Type dari klien.
 * Tipe sebenarnya ditentukan dari magic bytes; ekstensi simpan juga diambil
 * dari tipe terdeteksi, bukan dari nama berkas kiriman pengguna.
 */

export const BATAS_UKURAN = {
  pdf: 15 * 1024 * 1024,
  docx: 15 * 1024 * 1024,
  gambar: 2 * 1024 * 1024,
} as const;

export const BATAS_JUMLAH_PDF = 20;
export const BATAS_TOTAL_PDF = 50 * 1024 * 1024;
export const BATAS_JUMLAH_AGENDA = 10;
export const BATAS_TOTAL_AGENDA = 50 * 1024 * 1024;

export type JenisBerkas = keyof typeof BATAS_UKURAN;
export type EkstensiBerkas = ".pdf" | ".docx" | ".png" | ".jpg" | ".webp";

type TipeTerdeteksi = {
  ekstensi: EkstensiBerkas;
  mime: string;
  ekstensiDiterima: string[];
  jenis: JenisBerkas;
};

const PESAN_JENIS: Record<JenisBerkas, string> = {
  pdf: "Berkas harus PDF",
  docx: "Berkas harus DOCX",
  gambar: "Gambar harus PNG, JPG, atau WEBP",
};

function deteksiTipe(data: Buffer): TipeTerdeteksi | null {
  if (data.length < 8) return null;

  if (data.subarray(0, 5).toString("latin1") === "%PDF-") {
    return { ekstensi: ".pdf", mime: "application/pdf", ekstensiDiterima: [".pdf"], jenis: "pdf" };
  }
  if (
    data[0] === 0x89 &&
    data[1] === 0x50 &&
    data[2] === 0x4e &&
    data[3] === 0x47 &&
    data[4] === 0x0d &&
    data[5] === 0x0a &&
    data[6] === 0x1a &&
    data[7] === 0x0a
  ) {
    return { ekstensi: ".png", mime: "image/png", ekstensiDiterima: [".png"], jenis: "gambar" };
  }
  if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) {
    return { ekstensi: ".jpg", mime: "image/jpeg", ekstensiDiterima: [".jpg", ".jpeg"], jenis: "gambar" };
  }
  if (
    data.subarray(0, 4).toString("latin1") === "RIFF" &&
    data.subarray(8, 12).toString("latin1") === "WEBP"
  ) {
    return { ekstensi: ".webp", mime: "image/webp", ekstensiDiterima: [".webp"], jenis: "gambar" };
  }
  // DOCX adalah arsip ZIP yang wajib memuat struktur OOXML word/document.xml.
  if (data[0] === 0x50 && data[1] === 0x4b) {
    const latin = data.toString("latin1");
    if (latin.includes("[Content_Types].xml") && latin.includes("word/document.xml")) {
      return {
        ekstensi: ".docx",
        mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        ekstensiDiterima: [".docx"],
        jenis: "docx",
      };
    }
  }
  return null;
}

function namaTampilan(nama: string): string {
  const bersih = nama.replace(/[\u0000-\u001f\u007f]/g, "").replace(/[\\/]/g, "_").trim();
  return (bersih || "berkas").slice(0, 120);
}

function cocokDenganKiriman(nilai: File, tipe: TipeTerdeteksi): boolean {
  const namaKiriman = nilai.name.trim().slice(-120).toLowerCase();
  const ekstensiKiriman = namaKiriman.match(/\.[a-z0-9]+$/)?.[0] ?? "";
  if (!ekstensiKiriman || !tipe.ekstensiDiterima.includes(ekstensiKiriman)) return false;
  const mimeKiriman = (nilai.type || "").toLowerCase();
  return mimeKiriman === tipe.mime;
}

export type HasilBerkas =
  | {
      ok: true;
      buffer: Buffer;
      nama: string;
      namaAsli: string;
      ekstensi: EkstensiBerkas;
      mime: string;
      jenis: JenisBerkas;
    }
  | { ok: false; galat: string };

async function bacaFile(nilai: FormDataEntryValue | null, batasByte: number): Promise<Buffer | { galat: string }> {
  if (!(nilai instanceof File) || nilai.size === 0) {
    return { galat: "Berkas belum dipilih" };
  }
  if (nilai.size > batasByte) {
    const mb = Math.round(batasByte / (1024 * 1024));
    return { galat: `Ukuran berkas melebihi ${mb} MB` };
  }
  const buffer = Buffer.from(await nilai.arrayBuffer());
  if (buffer.length === 0 || buffer.length > batasByte) {
    return { galat: "Ukuran berkas tidak valid" };
  }
  return buffer;
}

function siapkan(
  nilai: File,
  buffer: Buffer,
  tipe: TipeTerdeteksi,
): HasilBerkas {
  // Nama simpan kanonis: ekstensi mengikuti magic bytes yang sudah diverifikasi.
  return {
    ok: true,
    buffer,
    nama: `berkas${tipe.ekstensi}`,
    namaAsli: namaTampilan(nilai.name),
    ekstensi: tipe.ekstensi,
    mime: tipe.mime,
    jenis: tipe.jenis,
  };
}

/** Baca dan periksa satu berkas dari FormData. */
export async function periksaBerkas(
  nilai: FormDataEntryValue | null,
  jenis: JenisBerkas,
): Promise<HasilBerkas> {
  if (!(nilai instanceof File) || nilai.size === 0) {
    return { ok: false, galat: "Berkas belum dipilih" };
  }
  const batas = BATAS_UKURAN[jenis];
  if (nilai.size > batas) {
    const mb = Math.round(batas / (1024 * 1024));
    return { ok: false, galat: `Ukuran berkas melebihi ${mb} MB` };
  }
  const buffer = await bacaFile(nilai, batas);
  if ("galat" in buffer) return { ok: false, galat: buffer.galat };

  const tipe = deteksiTipe(buffer);
  if (!tipe || tipe.jenis !== jenis) {
    return { ok: false, galat: "Isi berkas tidak sesuai dengan tipenya" };
  }
  if (!cocokDenganKiriman(nilai, tipe)) {
    return { ok: false, galat: PESAN_JENIS[jenis] };
  }
  return siapkan(nilai, buffer, tipe);
}

/** Baca dan periksa satu berkas lampiran agenda: PDF, DOCX, atau gambar. */
export async function periksaBerkasAgenda(nilai: FormDataEntryValue | null): Promise<HasilBerkas> {
  if (!(nilai instanceof File) || nilai.size === 0) {
    return { ok: false, galat: "Berkas belum dipilih" };
  }
  const batasAwal = Math.max(BATAS_UKURAN.pdf, BATAS_UKURAN.docx, BATAS_UKURAN.gambar);
  if (nilai.size > batasAwal) {
    return { ok: false, galat: "Ukuran berkas melebihi 15 MB" };
  }
  const buffer = await bacaFile(nilai, batasAwal);
  if ("galat" in buffer) return { ok: false, galat: buffer.galat };

  const tipe = deteksiTipe(buffer);
  if (!tipe) {
    return { ok: false, galat: "Berkas harus PDF, DOCX, atau gambar PNG/JPG/WEBP" };
  }
  const batas = BATAS_UKURAN[tipe.jenis];
  if (buffer.length > batas) {
    const mb = Math.round(batas / (1024 * 1024));
    return { ok: false, galat: `Ukuran berkas melebihi ${mb} MB` };
  }
  if (!cocokDenganKiriman(nilai, tipe)) {
    return { ok: false, galat: PESAN_JENIS[tipe.jenis] };
  }
  return siapkan(nilai, buffer, tipe);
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

/** Periksa banyak lampiran agenda (PDF, DOCX, gambar). */
export async function periksaBanyakAgenda(
  nilai: FormDataEntryValue[],
): Promise<{ siap: Array<Extract<HasilBerkas, { ok: true }>>; ditolak: string[] }> {
  const siap: Array<Extract<HasilBerkas, { ok: true }>> = [];
  const ditolak: string[] = [];
  let totalUkuran = 0;

  if (nilai.length > BATAS_JUMLAH_AGENDA) {
    ditolak.push(`Maksimal ${BATAS_JUMLAH_AGENDA} berkas per unggahan`);
  }

  for (const item of nilai.slice(0, BATAS_JUMLAH_AGENDA)) {
    const hasil = await periksaBerkasAgenda(item);
    if (!hasil.ok) {
      ditolak.push(hasil.galat);
      continue;
    }
    if (totalUkuran + hasil.buffer.length > BATAS_TOTAL_AGENDA) {
      ditolak.push("Total ukuran lampiran melebihi 50 MB");
      continue;
    }
    totalUkuran += hasil.buffer.length;
    siap.push(hasil);
  }
  return { siap, ditolak };
}

/** Periksa banyak lampiran surat. Hanya PDF dan gambar karena lampiran digabung ke PDF surat. */
export async function periksaBanyakLampiranSurat(
  nilai: FormDataEntryValue[],
): Promise<{ siap: Array<Extract<HasilBerkas, { ok: true }>>; ditolak: string[] }> {
  const siap: Array<Extract<HasilBerkas, { ok: true }>> = [];
  const ditolak: string[] = [];
  const berkas = nilai.filter((item): item is File => item instanceof File && item.size > 0);
  let totalUkuran = 0;

  if (berkas.length > BATAS_JUMLAH_AGENDA) {
    ditolak.push(`Maksimal ${BATAS_JUMLAH_AGENDA} berkas per unggahan`);
  }

  for (const item of berkas.slice(0, BATAS_JUMLAH_AGENDA)) {
    const hasil = await periksaBerkasAgenda(item);
    if (!hasil.ok) {
      ditolak.push(hasil.galat);
      continue;
    }
    if (hasil.jenis === "docx") {
      ditolak.push("Lampiran surat harus PDF atau gambar");
      continue;
    }
    if (totalUkuran + hasil.buffer.length > BATAS_TOTAL_AGENDA) {
      ditolak.push("Total ukuran lampiran melebihi 50 MB");
      continue;
    }
    totalUkuran += hasil.buffer.length;
    siap.push(hasil);
  }
  return { siap, ditolak };
}

export function pesanBerkasDitolak(daftar: string[]): string {
  if (daftar.length === 0) return "";
  const unik = Array.from(new Set(daftar));
  return unik.join(", ");
}
