import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

export const AKAR_PENYIMPANAN = path.join(process.cwd(), "storage");

export function jalurAman(relatif: string): string | null {
  const bersih = relatif.replace(/^\/+/, "");
  const penuh = path.resolve(AKAR_PENYIMPANAN, bersih);
  if (!penuh.startsWith(AKAR_PENYIMPANAN + path.sep)) return null;
  return penuh;
}

export async function simpanBerkas(
  data: Buffer | Uint8Array,
  namaAsli: string,
  folder: "arsip" | "aset" | "hasil",
): Promise<string> {
  const ekstensi = (path.extname(namaAsli) || ".bin").toLowerCase().slice(0, 8);
  const nama = `${randomUUID()}${ekstensi}`;
  const direktori = path.join(AKAR_PENYIMPANAN, folder);
  await mkdir(direktori, { recursive: true });
  await writeFile(path.join(direktori, nama), data);
  return `${folder}/${nama}`;
}

export async function bacaBerkas(relatif: string): Promise<Buffer | null> {
  const penuh = jalurAman(relatif);
  if (!penuh) return null;
  try {
    return await readFile(penuh);
  } catch {
    return null;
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
