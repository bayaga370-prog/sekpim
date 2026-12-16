import { NextResponse, type NextRequest } from "next/server";
import { ambilIpKlien, tujuanRedirectAman } from "@/lib/security";

/**
 * Lapisan pertahanan ringan di Edge:
 * 1. Batas laju per IP (token bucket) untuk meredam banjir permintaan.
 * 2. Header keamanan + CSP nonce untuk semua respons.
 * 3. Pemeriksaan awal cookie sesi; validasi sesi penuh tetap di server/DB.
 */

const KAPASITAS = 240;
const ISI_ULANG_PER_DETIK = 4;
const ember = new Map<string, { token: number; waktu: number }>();
const MAKS_ENTRI = 20_000;
const PRODUKSI = process.env.NODE_ENV === "production";

function bolehLewat(ip: string): boolean {
  const sekarang = Date.now();
  const lama = ember.get(ip);
  const isi = lama
    ? Math.min(KAPASITAS, lama.token + ((sekarang - lama.waktu) / 1000) * ISI_ULANG_PER_DETIK)
    : KAPASITAS;
  const sisa = isi - 1;
  ember.set(ip, { token: sisa, waktu: sekarang });

  if (ember.size > MAKS_ENTRI) {
    const potong = sekarang - 10 * 60 * 1000;
    for (const [kunci, nilai] of ember) if (nilai.waktu < potong) ember.delete(kunci);
  }
  return sisa >= 0;
}

function buatCsp(nonce: string, izinkanFrame = false): string {
  const scriptSrc = PRODUKSI
    ? `'self' 'nonce-${nonce}' 'strict-dynamic'`
    : "'self' 'unsafe-eval' 'unsafe-inline'";
  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    PRODUKSI ? "connect-src 'self'" : "connect-src 'self' ws: wss:",
    "frame-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    izinkanFrame ? "frame-ancestors 'self'" : "frame-ancestors 'none'",
    PRODUKSI ? "upgrade-insecure-requests" : "",
  ]
    .filter(Boolean)
    .join("; ");
}

function headerAman(respons: NextResponse, csp: string, izinkanFrame = false): NextResponse {
  respons.headers.set("Content-Security-Policy", csp);
  respons.headers.set("X-Content-Type-Options", "nosniff");
  respons.headers.set("X-Frame-Options", izinkanFrame ? "SAMEORIGIN" : "DENY");
  respons.headers.set("Referrer-Policy", "same-origin");
  respons.headers.set("X-Permitted-Cross-Domain-Policies", "none");
  respons.headers.set("X-DNS-Prefetch-Control", "off");
  respons.headers.set("Cross-Origin-Opener-Policy", "same-origin");
  respons.headers.set("Cross-Origin-Resource-Policy", "same-origin");
  respons.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=()");
  if (PRODUKSI) {
    respons.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains");
  }
  return respons;
}

export function middleware(request: NextRequest) {
  const nonce = crypto.randomUUID().replaceAll("-", "");
  const { pathname } = request.nextUrl;
  // Hanya berkas PDF yang boleh diiframe oleh halaman same-origin (pratinjau agenda).
  const izinkanFrame =
    pathname.startsWith("/api/berkas/") && pathname.toLowerCase().endsWith(".pdf");
  const csp = buatCsp(nonce, izinkanFrame);
  const ip = ambilIpKlien(request.headers);

  if (!bolehLewat(ip)) {
    return headerAman(
      new NextResponse("Terlalu banyak permintaan. Coba lagi sebentar.", {
        status: 429,
        headers: { "Retry-After": "10", "Content-Type": "text/plain; charset=utf-8" },
      }),
      csp,
      izinkanFrame,
    );
  }

  const punyaSesi = request.cookies.has("sekpim_sesi");
  const api = pathname.startsWith("/api/");

  if (api && !punyaSesi) {
    return headerAman(
      new NextResponse("Tidak diizinkan", {
        status: 401,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
      }),
      csp,
      izinkanFrame,
    );
  }

  const publik = pathname === "/login" || pathname.startsWith("/_next");
  if (!api && !publik && !punyaSesi) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = pathname === "/" ? "" : `?lanjut=${encodeURIComponent(tujuanRedirectAman(pathname))}`;
    return headerAman(NextResponse.redirect(url), csp, izinkanFrame);
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  const respons = NextResponse.next({ request: { headers: requestHeaders } });
  return headerAman(respons, csp, izinkanFrame);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
