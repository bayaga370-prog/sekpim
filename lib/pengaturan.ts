import { db } from "@/lib/db";

export type PengaturanTampil = {
  namaSitus: string;
  deskripsi: string;
  kataKunci: string | null;
  alamat: string | null;
  telepon: string | null;
  email: string | null;
  logoPath: string | null;
  faviconPath: string | null;
};

export const PENGATURAN_DEFAULT: PengaturanTampil = {
  namaSitus: "Sekpim",
  deskripsi: "Generator surat dan arsip dinamis sekretariat pimpinan.",
  kataKunci: null,
  alamat: null,
  telepon: null,
  email: null,
  logoPath: null,
  faviconPath: null,
};

let singgahan: { nilai: PengaturanTampil; waktu: number } | null = null;
const UMUR_SINGGAHAN_MS = 5_000;

export async function ambilPengaturan(paksa = false): Promise<PengaturanTampil> {
  if (!paksa && singgahan && Date.now() - singgahan.waktu < UMUR_SINGGAHAN_MS) {
    return singgahan.nilai;
  }
  try {
    const baris = await db.pengaturan.findUnique({ where: { id: 1 } });
    const nilai: PengaturanTampil = baris
      ? {
          namaSitus: baris.namaSitus,
          deskripsi: baris.deskripsi,
          kataKunci: baris.kataKunci,
          alamat: baris.alamat,
          telepon: baris.telepon,
          email: baris.email,
          logoPath: baris.logoPath,
          faviconPath: baris.faviconPath,
        }
      : PENGATURAN_DEFAULT;
    singgahan = { nilai, waktu: Date.now() };
    return nilai;
  } catch {
    return PENGATURAN_DEFAULT;
  }
}

export function lupakanSinggahan() {
  singgahan = null;
}
