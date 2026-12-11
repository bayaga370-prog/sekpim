import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/lib/db";

const scryptAsync = promisify(scrypt);
const NAMA_COOKIE = "sekpim_sesi";
const UMUR_SESI_HARI = 7;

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
  const kunci = (await scryptAsync(password, garam, 64)) as Buffer;
  const asli = Buffer.from(isi, "hex");
  if (asli.length !== kunci.length) return false;
  return timingSafeEqual(asli, kunci);
}

export async function ipDariHeader(): Promise<string> {
  const h = await headers();
  const maju = h.get("x-forwarded-for");
  return (maju?.split(",")[0] ?? h.get("x-real-ip") ?? "lokal").trim().slice(0, 64);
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
      ip: await ipDariHeader(),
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
  jar.delete(NAMA_COOKIE);
}

export type PenggunaAktif = { id: number; username: string; nama: string };

export const penggunaSekarang = cache(async (): Promise<PenggunaAktif | null> => {
  const token = (await cookies()).get(NAMA_COOKIE)?.value;
  if (!token) return null;
  const sesi = await db.sesi.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { pengguna: true },
  });
  if (!sesi || sesi.expiresAt < new Date()) return null;
  return { id: sesi.pengguna.id, username: sesi.pengguna.username, nama: sesi.pengguna.nama };
});

export async function wajibMasuk(): Promise<PenggunaAktif> {
  const pengguna = await penggunaSekarang();
  if (!pengguna) redirect("/login");
  return pengguna;
}

/** Untuk route API: kembalikan true bila sesi valid. */
export async function sesiValid(): Promise<boolean> {
  return (await penggunaSekarang()) !== null;
}

const BATAS_GAGAL = 8;
const JENDELA_MENIT = 15;

export async function terlaluBanyakPercobaan(ip: string): Promise<boolean> {
  const sejak = new Date(Date.now() - JENDELA_MENIT * 60 * 1000);
  const jumlah = await db.loginAttempt.count({ where: { ip, berhasil: false, createdAt: { gte: sejak } } });
  return jumlah >= BATAS_GAGAL;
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
