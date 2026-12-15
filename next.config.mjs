/** @type {import('next').NextConfig} */

const originTambahan = (process.env.ALLOWED_ORIGINS ?? "")
  .split(",")
  .map((nilai) => nilai.trim())
  .filter(Boolean)
  .map((nilai) => {
    if (!nilai.includes("://")) return nilai;
    try {
      return new URL(nilai).host;
    } catch {
      return "";
    }
  })
  .filter(Boolean);

const originPengembangan = ["localhost:3000", "127.0.0.1:3000", "*.freebuff.site", "*.agent37.app"];
const allowedOrigins = Array.from(
  new Set(process.env.NODE_ENV === "production" ? originTambahan : [...originTambahan, ...originPengembangan]),
);

const nextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["pdfkit", "pdfjs-dist", "tesseract.js", "@napi-rs/canvas"],
  experimental: {
    // Form memakai Server Actions. Isi ALLOWED_ORIGINS dengan origin persis di production;
    // wildcard hanya dipakai saat pengembangan agar pratinjau lokal tetap berfungsi.
    serverActions: {
      ...(allowedOrigins.length > 0 ? { allowedOrigins } : {}),
      // Unggah banyak PDF sekaligus; batas ini juga menahan kiriman raksasa.
      bodySizeLimit: "64mb",
    },
    // Middleware membaca isi permintaan; batasnya harus cukup untuk unggahan.
    middlewareClientMaxBodySize: "64mb",
  },
};

export default nextConfig;
