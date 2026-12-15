/**
 * Utilitas keamanan yang aman dipakai di Edge (middleware) maupun Node.
 * Jangan impor modul Node-only (fs, crypto, next/headers) di file ini.
 */

export const PERAN = ["ADMIN", "OPERATOR"] as const;
export type Peran = (typeof PERAN)[number];

export function peranSah(nilai: unknown): nilai is Peran {
  return typeof nilai === "string" && (PERAN as readonly string[]).includes(nilai);
}

const ID_MAKS = 2_147_483_647;

/** ID database harus bilangan bulat positif yang aman. */
export function idPositif(nilai: unknown): number | null {
  if (typeof nilai === "number") {
    return Number.isInteger(nilai) && nilai > 0 && nilai <= ID_MAKS ? nilai : null;
  }
  if (typeof nilai !== "string") return null;
  const bersih = nilai.trim();
  if (!/^[1-9]\d{0,9}$/.test(bersih)) return null;
  const angka = Number(bersih);
  return angka > 0 && angka <= ID_MAKS ? angka : null;
}

/** Batasi pesan dari query string agar tidak membengkakkan halaman. */
export function pesanQuery(nilai: unknown, maks = 300): string {
  return typeof nilai === "string" ? nilai.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").slice(0, maks) : "";
}

function bulatkan(angka: number, min: number, maks: number): number {
  if (!Number.isFinite(angka)) return min;
  return Math.min(maks, Math.max(min, Math.trunc(angka)));
}

function alamatIpValid(nilai: string): string | null {
  let ip = nilai.trim();
  if (!ip) return null;

  if (ip.startsWith("[") && ip.includes("]")) {
    ip = ip.slice(1, ip.indexOf("]"));
  } else if (/^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(ip)) {
    ip = ip.slice(0, ip.lastIndexOf(":"));
  }

  if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(ip)) {
    const bagian = ip.split(".").map(Number);
    return bagian.every((n) => n >= 0 && n <= 255) ? ip : null;
  }
  if (ip.includes(":") && /^[0-9a-f:]{2,45}$/i.test(ip)) {
    return ip.toLowerCase();
  }
  return null;
}

/**
 * Ambil IP klien dari proxy tepercaya.
 * `X-Forwarded-For` dibaca dari kanan sejumlah hop proxy (`TRUST_PROXY_HOPS`),
 * sehingga nilai palsu yang dikirim klien di sisi kiri tidak dipercaya.
 */
export function ambilIpKlien(
  header: { get(nama: string): string | null },
  hops = Number(process.env.TRUST_PROXY_HOPS ?? 1),
): string {
  const jumlahHop = bulatkan(hops, 0, 10);
  if (jumlahHop > 0) {
    const xff = header.get("x-forwarded-for");
    if (xff) {
      const daftar = xff
        .split(",")
        .map((bagian) => bagian.trim())
        .filter(Boolean);
      const kandidat = daftar[Math.max(0, daftar.length - jumlahHop)];
      const valid = kandidat ? alamatIpValid(kandidat) : null;
      if (valid) return valid.slice(0, 64);
    }
  }
  const real = header.get("x-real-ip");
  const validReal = real ? alamatIpValid(real) : null;
  if (validReal) return validReal.slice(0, 64);
  return "lokal";
}

/** Daftar origin tambahan dari env, dipisah koma. */
export function daftarOriginTambahan(): string[] {
  return (process.env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((bagian) => bagian.trim())
    .filter(Boolean);
}

/**
 * Cocokkan header Origin dengan host permintaan atau daftar origin yang diizinkan.
 * Cegah CSRF pada Server Action dan form POST.
 */
export function originPermintaanDiizinkan(
  origin: string | null,
  host: string | null,
  proto: string | null,
): boolean {
  if (!origin) return true;
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return false;
  if (url.username || url.password) return false;

  if (process.env.NODE_ENV !== "production") {
    const namaHost = url.hostname.toLowerCase();
    if (
      namaHost === "localhost" ||
      namaHost === "127.0.0.1" ||
      namaHost.endsWith(".freebuff.site") ||
      namaHost.endsWith(".agent37.app")
    ) {
      return true;
    }
  }

  const hostPermintaan = (host ?? "").split(",")[0]?.trim().toLowerCase() ?? "";
  if (hostPermintaan) {
    const hostOrigin = url.host.toLowerCase();
    if (hostOrigin === hostPermintaan) {
      const protoPermintaan = (proto ?? "").split(",")[0]?.trim().toLowerCase();
      if (!protoPermintaan || url.protocol === `${protoPermintaan}:`) return true;
    }
  }

  return daftarOriginTambahan().some((izin) => {
    try {
      if (izin.includes("://")) return new URL(izin).origin === url.origin;
      return izin.toLowerCase() === url.host.toLowerCase();
    } catch {
      return false;
    }
  });
}

/** Pastikan tujuan redirect hanya path internal, bukan URL terbuka. */
export function tujuanRedirectAman(nilai: unknown): string {
  if (typeof nilai !== "string") return "/";
  const calon = nilai.trim();
  if (!calon || calon.length > 500) return "/";
  if (!calon.startsWith("/") || calon.startsWith("//")) return "/";
  if (calon.includes("\\") || /[\u0000-\u001f\u007f]/.test(calon)) return "/";
  try {
    const url = new URL(calon, "https://internal.invalid");
    if (url.origin !== "https://internal.invalid") return "/";
    const hasil = `${url.pathname}${url.search}${url.hash}`;
    return hasil.startsWith("/") && !hasil.startsWith("//") ? hasil : "/";
  } catch {
    return "/";
  }
}
