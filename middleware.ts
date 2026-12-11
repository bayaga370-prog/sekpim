import { NextResponse, type NextRequest } from "next/server";

/**
 * Dua lapis pertahanan ringan:
 * 1. Batas laju per IP (token bucket) untuk meredam banjir permintaan.
 * 2. Header keamanan untuk semua respons.
 * Penyimpanan di memori proses; sesi dan percobaan login tetap dicatat di database.
 */

const KAPASITAS = 240;
const ISI_ULANG_PER_DETIK = 4;
const ember = new Map<string, { token: number; waktu: number }>();
const MAKS_ENTRI = 20_000;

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

function headerAman(respons: NextResponse): NextResponse {
  respons.headers.set("X-Content-Type-Options", "nosniff");
  respons.headers.set("X-Frame-Options", "SAMEORIGIN");
  respons.headers.set("Referrer-Policy", "same-origin");
  respons.headers.set("X-Permitted-Cross-Domain-Policies", "none");
  respons.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  return respons;
}

export function middleware(request: NextRequest) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip") ??
    "lokal";

  if (!bolehLewat(ip)) {
    return headerAman(
      new NextResponse("Terlalu banyak permintaan. Coba lagi sebentar.", {
        status: 429,
        headers: { "Retry-After": "10", "Content-Type": "text/plain; charset=utf-8" },
      }),
    );
  }

  const { pathname } = request.nextUrl;
  const publik = pathname === "/login" || pathname.startsWith("/api/") || pathname.startsWith("/_next");
  const punyaSesi = request.cookies.has("sekpim_sesi");

  if (!publik && !punyaSesi) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = pathname === "/" ? "" : `?lanjut=${encodeURIComponent(pathname)}`;
    return headerAman(NextResponse.redirect(url));
  }

  if (pathname === "/login" && punyaSesi) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return headerAman(NextResponse.redirect(url));
  }

  return headerAman(NextResponse.next());
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
