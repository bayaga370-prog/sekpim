/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["pdfkit", "pdfjs-dist", "tesseract.js", "@napi-rs/canvas"],
  experimental: {
    // Form memakai Server Actions. Proxy pratinjau meneruskan host publik,
    // jadi origin pratinjau harus diizinkan.
    serverActions: {
      allowedOrigins: ["*.freebuff.site", "*.agent37.app", "localhost:3000", "127.0.0.1:3000"],
      // Unggah banyak PDF sekaligus; batas ini juga menahan kiriman raksasa.
      bodySizeLimit: "64mb",
    },
    // Middleware membaca isi permintaan; batasnya harus cukup untuk unggahan.
    middlewareClientMaxBodySize: "64mb",
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
