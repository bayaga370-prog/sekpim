import { mkdir, readFile, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

export const AKAR_PENYIMPANAN = path.join(process.cwd(), "storage");

export type FolderPenyimpanan = "arsip" | "aset" | "hasil" | "agenda" | "surat";

const FOLDER_IZIN = new Set<string>(["arsip", "aset", "hasil", "agenda", "surat"]);
const EKSTENSI_IZIN = new Set([".pdf", ".docx", ".png", ".jpg", ".jpeg", ".webp"]);
const POLA_NAMA = /^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$/;
const UKURAN_MAKS_BACA = 25 * 1024 * 1024;

/** Ubah path relatif menjadi path absolut hanya jika berada di dalam storage. */
export function jalurAman(relatif: string): string | null {
  if (typeof relatif !== "string" || !relatif || relatif.length > 255) return null;
  if (relatif.includes("\0") || relatif.includes("\\")) return null;
  const segmen = relatif.replace(/^\/+/, "").split("/");
  if (segmen.length !== 2) return null;
  const [folder, nama] = segmen;
  if (!FOLDER_IZIN.has(folder)) return null;
  if (!POLA_NAMA.test(nama) || nama.includes("..")) return null;
  const ekstensi = path.extname(nama).toLowerCase();
  if (!EKSTENSI_IZIN.has(ekstensi)) return null;

  const penuh = path.resolve(AKAR_PENYIMPANAN, folder, nama);
  const akar = path.resolve(AKAR_PENYIMPANAN);
  if (!penuh.startsWith(akar + path.sep)) return null;
  return penuh;
}

export async function simpanBerkas(
  data: Buffer | Uint8Array,
  namaAsli: string,
  folder: FolderPenyimpanan,
): Promise<string> {
  if (!FOLDER_IZIN.has(folder)) throw new Error("Folder penyimpanan tidak diizinkan");
  const ekstensi = (path.extname(path.basename(namaAsli)) || ".bin").toLowerCase().slice(0, 8);
  if (!EKSTENSI_IZIN.has(ekstensi)) throw new Error("Ekstensi berkas tidak diizinkan");
  const nama = `${randomUUID()}${ekstensi}`;
  const direktori = path.join(AKAR_PENYIMPANAN, folder);
  await mkdir(direktori, { recursive: true, mode: 0o700 });
  await writeFile(path.join(direktori, nama), data, { flag: "wx", mode: 0o600 });
  return `${folder}/${nama}`;
}

export async function bacaBerkas(relatif: string): Promise<Buffer | null> {
  const penuh = jalurAman(relatif);
  if (!penuh) return null;
  try {
    const info = await stat(penuh);
    if (!info.isFile() || info.size > UKURAN_MAKS_BACA) return null;
    return await readFile(penuh);
  } catch {
    return null;
  }
}

export async function hapusBerkas(relatif: string): Promise<void> {
  const penuh = jalurAman(relatif);
  if (!penuh) return;
  try {
    await unlink(penuh);
  } catch {
    /* berkas sudah tidak ada */
  }
}

export function namaUnduhan(namaSurat: string, nomor: string, ekstensi: string): string {
  const dasar = `${namaSurat} ${nomor}`
    .replace(/[\\/:*?"<>|]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 90);
  return `${dasar}.${ekstensi}`;
}
