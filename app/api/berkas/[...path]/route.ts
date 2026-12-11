import path from "node:path";
import { bacaBerkas } from "@/lib/storage";
import { sesiValid } from "@/lib/auth";

const TIPE: Record<string, string> = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

export async function GET(_request: Request, konteks: { params: Promise<{ path: string[] }> }) {
  if (!(await sesiValid())) return new Response("Tidak diizinkan", { status: 401 });

  const { path: segmen } = await konteks.params;
  const relatif = segmen.join("/");
  const isi = await bacaBerkas(relatif);
  if (!isi) return new Response("Berkas tidak ditemukan", { status: 404 });

  const tipe = TIPE[path.extname(relatif).toLowerCase()] ?? "application/octet-stream";
  return new Response(new Uint8Array(isi), {
    headers: {
      "Content-Type": tipe,
      "Cache-Control": "private, max-age=600",
      "Content-Disposition": "inline",
    },
  });
}
