import { db } from "@/lib/db";
import { penggunaSekarang } from "@/lib/auth";
import { ambilPengaturan } from "@/lib/pengaturan";
import {
  parseFilterDariUrl,
  ringkasanFilterAgenda,
  whereAgendaPimpinan,
  whereLampiranAgenda,
} from "@/lib/agendaFilter";
import { buatPdfAgendaList, kopDariMasterKop, kopDariPengaturan } from "@/lib/pdfAgenda";

const BATAS_AGENDA = 1000;

export async function GET(request: Request) {
  const pengguna = await penggunaSekarang();
  if (!pengguna) return new Response("Tidak diizinkan", { status: 401 });

  const filter = parseFilterDariUrl(new URL(request.url));
  const [agenda, kopAktif, pengaturan] = await Promise.all([
    db.agendaPimpinan.findMany({
      where: whereAgendaPimpinan(filter),
      orderBy: { tanggalJam: "asc" },
      take: BATAS_AGENDA,
      include: {
        lampiran: {
          where: filter.adaFilterLampiran ? whereLampiranAgenda(filter) : undefined,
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

  if (agenda.length === 0) {
    return new Response("Tidak ada agenda untuk diekspor", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const isi = await buatPdfAgendaList({
    kop: kopAktif ? kopDariMasterKop(kopAktif) : kopDariPengaturan(pengaturan),
    items: agenda,
    filter: ringkasanFilterAgenda(filter),
    dicetakOleh: pengguna.nama,
    dicetakPada: new Date(),
  });

  const nama = `Buku-Agenda-Pimpinan${filter.tahun ? `-${filter.tahun}` : ""}.pdf`;
  return new Response(new Uint8Array(isi), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(nama)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
