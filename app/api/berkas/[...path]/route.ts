import path from "node:path";
import { bacaBerkas } from "@/lib/storage";
import { sesiValid } from "@/lib/auth";

const TIPE: Record<string, string> = {
  ".pdf": "application/pdf",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

export async function GET(_request: Request, konteks: { params: Promise<{ path: string[] }> }) {
  if (!(await sesiValid())) return new Response("Tidak diizinkan", { status: 401 });

  const { path: segmen } = await konteks.params;
  if (!Array.isArray(segmen) || segmen.length !== 2) {
    return new Response("Berkas tidak ditemukan", { status: 404 });
  }
  const relatif = segmen.join("/");
  const ekstensi = path.extname(relatif).toLowerCase();
  const tipe = TIPE[ekstensi];
  if (!tipe) return new Response("Berkas tidak ditemukan", { status: 404 });

  const isi = await bacaBerkas(relatif);
  if (!isi) return new Response("Berkas tidak ditemukan", { status: 404 });

  const headers: Record<string, string> = {
    "Content-Type": tipe,
    "Content-Disposition": `${ekstensi === ".docx" ? "attachment" : "inline"}; filename="berkas${ekstensi}"`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": "same-origin",
  };
  if (ekstensi === ".pdf") {
    // Hanya PDF yang boleh dipratinjau dalam iframe same-origin.
    headers["X-Frame-Options"] = "SAMEORIGIN";
    headers["Content-Security-Policy"] = "frame-ancestors 'self'";
  } else {
    headers["Content-Security-Policy"] = "default-src 'none'; sandbox";
  }
  return new Response(new Uint8Array(isi), { headers });
}
