import { db } from "@/lib/db";
import { sesiValid } from "@/lib/auth";

// Cari surat keluar untuk pilihan lampiran di luar 100 surat terbaru.
export async function GET(request: Request) {
  if (!(await sesiValid())) return new Response("Tidak diizinkan", { status: 401 });

  const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 80);
  if (q.length < 2) return Response.json({ hasil: [] });

  const daftar = await db.arsipSuratKeluar.findMany({
    where: {
      OR: [
        { nomorLengkap: { contains: q, mode: "insensitive" } },
        { perihal: { contains: q, mode: "insensitive" } },
      ],
    },
    orderBy: [{ tanggal: "desc" }, { id: "desc" }],
    take: 50,
    select: { id: true, nomorLengkap: true, perihal: true },
  });

  return Response.json({
    hasil: daftar.map((s) => ({ id: s.id, nomor: s.nomorLengkap, perihal: s.perihal })),
  });
}
