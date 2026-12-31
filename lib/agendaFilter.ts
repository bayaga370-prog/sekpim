import { Prisma } from "@prisma/client";
import { kategoriSah, labelKategori, type KategoriLampiran } from "@/lib/kategori";

export type FilterAgenda = {
  q: string;
  kategori: KategoriLampiran | "";
  tahun: number | null;
  pimpinan: string;
  adaFilter: boolean;
  adaFilterLampiran: boolean;
};

/** Parser filter yang dipakai bersama oleh halaman /agenda dan ekspor PDF. */
export function parseFilterAgenda(params: {
  q?: unknown;
  kategori?: unknown;
  tahun?: unknown;
  pimpinan?: unknown;
}): FilterAgenda {
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const kategori = kategoriSah(params.kategori) ? params.kategori : "";
  const tahunAngka = /^\d{4}$/.test(typeof params.tahun === "string" ? params.tahun : "")
    ? Number(params.tahun)
    : null;
  const tahun = tahunAngka && tahunAngka >= 2000 && tahunAngka <= 2100 ? tahunAngka : null;
  const pimpinan = typeof params.pimpinan === "string" ? params.pimpinan.trim().slice(0, 120) : "";
  return {
    q,
    kategori,
    tahun,
    pimpinan,
    adaFilter: Boolean(q || kategori || tahun || pimpinan),
    adaFilterLampiran: Boolean(q || kategori),
  };
}

export function parseFilterDariUrl(url: URL): FilterAgenda {
  return parseFilterAgenda({
    q: url.searchParams.get("q") ?? "",
    kategori: url.searchParams.get("kategori") ?? "",
    tahun: url.searchParams.get("tahun") ?? "",
    pimpinan: url.searchParams.get("pimpinan") ?? "",
  });
}

export function whereLampiranAgenda(filter: FilterAgenda): Prisma.LampiranAgendaWhereInput {
  const where: Prisma.LampiranAgendaWhereInput = {};
  if (filter.kategori) where.kategori = filter.kategori;
  if (filter.q) {
    where.OR = [
      { isiTeks: { contains: filter.q, mode: "insensitive" } },
      { namaAsli: { contains: filter.q, mode: "insensitive" } },
    ];
  }
  return where;
}

export function whereAgendaPimpinan(filter: FilterAgenda): Prisma.AgendaPimpinanWhereInput {
  const where: Prisma.AgendaPimpinanWhereInput = {};
  if (filter.tahun) {
    where.tanggalJam = {
      gte: new Date(filter.tahun, 0, 1),
      lt: new Date(filter.tahun + 1, 0, 1),
    };
  }
  if (filter.pimpinan) where.pimpinan = filter.pimpinan;
  if (filter.adaFilterLampiran) where.lampiran = { some: whereLampiranAgenda(filter) };
  return where;
}

/** Query string berisi filter aktif, untuk tombol Ekspor PDF. */
export function queryEksporAgenda(filter: FilterAgenda): string {
  const params = new URLSearchParams();
  if (filter.q) params.set("q", filter.q);
  if (filter.kategori) params.set("kategori", filter.kategori);
  if (filter.tahun) params.set("tahun", String(filter.tahun));
  if (filter.pimpinan) params.set("pimpinan", filter.pimpinan);
  return params.toString();
}

/** Ringkasan filter untuk dicetak di kepala PDF. */
export function ringkasanFilterAgenda(filter: FilterAgenda): string {
  const bagian: string[] = [];
  if (filter.q) bagian.push(`kata kunci "${filter.q}"`);
  if (filter.kategori) bagian.push(`kategori ${labelKategori(filter.kategori)}`);
  if (filter.tahun) bagian.push(`tahun ${filter.tahun}`);
  if (filter.pimpinan) bagian.push(`pimpinan ${filter.pimpinan}`);
  return bagian.length > 0 ? `Filter: ${bagian.join("; ")}` : "Semua agenda";
}
