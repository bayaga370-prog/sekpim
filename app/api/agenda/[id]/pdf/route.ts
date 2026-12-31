import { db } from "@/lib/db";
import { penggunaSekarang } from "@/lib/auth";
import { idPositif } from "@/lib/security";
import { ambilPengaturan } from "@/lib/pengaturan";
import { buatPdfAgendaDetail, kopDariMasterKop, kopDariPengaturan } from "@/lib/pdfAgenda";

export async function GET(_request: Request, konteks: { params: Promise<{ id: string }> }) {
  const pengguna = await penggunaSekarang();
  if (!pengguna) return new Response("Tidak diizinkan", { status: 401 });

  const { id } = await konteks.params;
  const idAgenda = idPositif(id);
  if (!idAgenda) return new Response("ID agenda tidak valid", { status: 400 });

  const [agenda, kopAktif, pengaturan] = await Promise.all([
    db.agendaPimpinan.findUnique({
      where: { id: idAgenda },
      include: {
        lampiran: {
          orderBy: { createdAt: "desc" },
          select: { namaAsli: true, kategori: true, tipe: true, ukuran: true },
        },
      },
    }),
    db.masterKop.findFirst({
      where: { isActive: true },
      orderBy: [{ isDefault: "desc" }, { id: "asc" }],
    }),
    ambilPengaturan(),
  ]);
  if (!agenda) return new Response("Agenda tidak ditemukan", { status: 404 });

  const isi = await buatPdfAgendaDetail({
    kop: kopAktif ? kopDariMasterKop(kopAktif) : kopDariPengaturan(pengaturan),
    agenda,
    dicetakOleh: pengguna.nama,
    dicetakPada: new Date(),
  });

  const nama = `Lembar-Agenda-${agenda.id}.pdf`;
  return new Response(new Uint8Array(isi), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(nama)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
