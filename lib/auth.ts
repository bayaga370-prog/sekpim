import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/lib/db";
import {
  ambilIpKlien,
  originPermintaanDiizinkan,
  peranSah,
  type Peran,
} from "@/lib/security";

const scryptAsync = promisify(scrypt);
const NAMA_COOKIE = "sekpim_sesi";
const UMUR_SESI_HARI = 7;

/**
 * Hash scrypt palsu untuk menyamakan waktu respons saat username tidak ada.
 * Tidak dipakai untuk akun nyata dan tidak cocok dengan kata sandi apa pun.
 */
const HASH_PALSU =
  "scrypt$2913d3e9933a2829f52c0462dda996f9$817af13e4012d25bf8757c5aa37f02ebc21240c668a8e603cb03ffe257bd5c8193e43a70fbc5d1546c0ceed29bbd915ae6cb825dd2a64db18a86708b51e57745";

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function hashPassword(password: string): Promise<string> {
  const garam = randomBytes(16).toString("hex");
  const kunci = (await scryptAsync(password, garam, 64)) as Buffer;
  return `scrypt$${garam}$${kunci.toString("hex")}`;
}

/** Perbandingan waktu-tetap agar tebakan password tidak bocor lewat waktu respons. */
export async function verifikasiPassword(password: string, hash: string): Promise<boolean> {
  const [algoritma, garam, isi] = hash.split("$");
  if (algoritma !== "scrypt" || !garam || !isi) return false;
  try {
    const kunci = (await scryptAsync(password, garam, 64)) as Buffer;
    const asli = Buffer.from(isi, "hex");
    if (asli.length !== kunci.length) return false;
    return timingSafeEqual(asli, kunci);
  } catch {
    return false;
  }
}

export async function ipDariHeader(): Promise<string> {
  return ambilIpKlien(await headers());
}

/** Periksa Origin dan Sec-Fetch-Site untuk semua mutasi (CSRF defense in depth). */
export async function asalPermintaanSah(): Promise<boolean> {
  const h = await headers();
  if (h.get("sec-fetch-site") === "cross-site") return false;
  return originPermintaanDiizinkan(
    h.get("origin"),
    h.get("x-forwarded-host") ?? h.get("host"),
    h.get("x-forwarded-proto"),
  );
}

export async function buatSesi(penggunaId: number): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const h = await headers();
  const kedaluwarsa = new Date(Date.now() + UMUR_SESI_HARI * 24 * 60 * 60 * 1000);

  await db.sesi.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  await db.sesi.create({
    data: {
      tokenHash: hashToken(token),
      penggunaId,
      ip: ambilIpKlien(h),
      userAgent: (h.get("user-agent") ?? "").slice(0, 200),
      expiresAt: kedaluwarsa,
    },
  });

  (await cookies()).set(NAMA_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: kedaluwarsa,
  });
}

export async function hapusSesi(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(NAMA_COOKIE)?.value;
  if (token) await db.sesi.deleteMany({ where: { tokenHash: hashToken(token) } });
  jar.set(NAMA_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export type PenggunaAktif = { id: number; username: string; nama: string; peran: Peran };

export const penggunaSekarang = cache(async (): Promise<PenggunaAktif | null> => {
  const token = (await cookies()).get(NAMA_COOKIE)?.value;
  if (!token || token.length > 512) return null;
  const sesi = await db.sesi.findUnique({
    where: { tokenHash: hashToken(token) },
    include: {
      pengguna: { select: { id: true, username: true, nama: true, peran: true } },
    },
  });
  if (!sesi || sesi.expiresAt < new Date()) return null;
  if (!peranSah(sesi.pengguna.peran)) return null;
  return {
    id: sesi.pengguna.id,
    username: sesi.pengguna.username,
    nama: sesi.pengguna.nama,
    peran: sesi.pengguna.peran,
  };
});

/** Guard halaman server component. */
export async function wajibMasuk(peranDiizinkan?: readonly Peran[]): Promise<PenggunaAktif> {
  const pengguna = await penggunaSekarang();
  if (!pengguna) redirect("/login?galat=Sesi+tidak+valid");
  if (peranDiizinkan && !peranDiizinkan.includes(pengguna.peran)) {
    redirect("/?galat=Akses+ditolak");
  }
  return pengguna;
}

/** Guard wajib untuk setiap Server Action yang mengubah data. */
export async function wajibAksi(peranDiizinkan?: readonly Peran[]): Promise<PenggunaAktif> {
  if (!(await asalPermintaanSah())) {
    redirect("/login?galat=Permintaan+tidak+sah");
  }
  const pengguna = await penggunaSekarang();
  if (!pengguna) {
    redirect("/login?galat=Sesi+tidak+valid");
  }
  if (peranDiizinkan && !peranDiizinkan.includes(pengguna.peran)) {
    redirect("/?galat=Akses+ditolak");
  }
  return pengguna;
}

/** Untuk route API: pastikan sesi valid (dan opsional perannya). */
export async function sesiValid(peranDiizinkan?: readonly Peran[]): Promise<boolean> {
  const pengguna = await penggunaSekarang();
  if (!pengguna) return false;
  return !peranDiizinkan || peranDiizinkan.includes(pengguna.peran);
}

const BATAS_GAGAL_IP = 8;
const BATAS_GAGAL_USERNAME = 20;
const JENDELA_MENIT = 15;

export async function terlaluBanyakPercobaan(ip: string, username?: string): Promise<boolean> {
  const sejak = new Date(Date.now() - JENDELA_MENIT * 60 * 1000);
  const [jumlahIp, jumlahUsername] = await Promise.all([
    db.loginAttempt.count({ where: { ip, berhasil: false, createdAt: { gte: sejak } } }),
    username
      ? db.loginAttempt.count({
          where: {
            username: username.toLowerCase().slice(0, 80),
            berhasil: false,
            createdAt: { gte: sejak },
          },
        })
      : Promise.resolve(0),
  ]);
  return jumlahIp >= BATAS_GAGAL_IP || jumlahUsername >= BATAS_GAGAL_USERNAME;
}

export async function catatPercobaan(
  ip: string,
  username: string,
  berhasil: boolean,
  penggunaId?: number,
): Promise<void> {
  await db.loginAttempt.create({
    data: { ip, username: username.slice(0, 80), berhasil, penggunaId: penggunaId ?? null },
  });
  // Simpan riwayat 7 hari saja.
  await db.loginAttempt.deleteMany({
    where: { createdAt: { lt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } },
  });
}

export { HASH_PALSU };
