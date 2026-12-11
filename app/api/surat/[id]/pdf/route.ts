import { db } from "@/lib/db";
import { bacaBerkas } from "@/lib/storage";
import { buatPdf } from "@/lib/pdf";
import { dataSuratDari } from "@/lib/surat";
import { KOTA_SURAT, type Kertas } from "@/lib/config";
import { sesiValid } from "@/lib/auth";

export async function GET(request: Request, konteks: { params: Promise<{ id: string }> }) {
  if (!(await sesiValid())) return new Response("Tidak diizinkan", { status: 401 });

  const { id } = await konteks.params;
  const arsip = await db.arsipSuratKeluar.findUnique({ where: { id: Number(id) } });
  if (!arsip) return new Response("Surat tidak ditemukan", { status: 404 });

  const kertas: Kertas = new URL(request.url).searchParams.get("kertas") === "F4" ? "F4" : "A4";

  let isi = arsip.pdfPath ? await bacaBerkas(arsip.pdfPath) : null;
  if (!isi) {
    const data = await dataSuratDari(arsip, { kertas, kota: KOTA_SURAT });
    if (!data) return new Response("Data surat tidak lengkap", { status: 422 });
    isi = await buatPdf(data);
  }

  const nama = `Surat ${arsip.nomorLengkap.replace(/\//g, "-")}.pdf`;
  return new Response(new Uint8Array(isi), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(nama)}`,
      "Cache-Control": "no-store",
    },
  });
}
