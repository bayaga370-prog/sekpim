import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { ocrPdf } from "@/lib/ocr";

export type HasilEkstraksi = {
  teks: string;
  halaman: number;
  kemungkinanPindai: boolean;
  sumberOcr: boolean;
};

type PdfTextItem = {
  str?: string;
  transform?: number[];
  width?: number;
};

const MAKS_HALAMAN_TEKS = 100;

async function teksLapisanPdf(data: Uint8Array): Promise<{ teks: string; halaman: number }> {
  const tugas = getDocument({ data, useSystemFonts: true });
  const dokumen = await tugas.promise;
  const jumlahHalaman = dokumen.numPages;
  const batas = Math.min(jumlahHalaman, MAKS_HALAMAN_TEKS);
  let teks = "";
  for (let i = 1; i <= batas; i += 1) {
    const halaman = await dokumen.getPage(i);
    const isi = await halaman.getTextContent();
    const items = (isi.items as PdfTextItem[]).filter(
      (it) => typeof it.str === "string" && it.str.trim().length > 0 && Array.isArray(it.transform)
    );

    if (items.length === 0) continue;

    // Cari batas margin kiri utama halaman untuk mendeteksi indentasi multilevel list
    const semuaX = items.map((it) => it.transform![4]).sort((a, b) => a - b);
    const marginKiri = semuaX[Math.floor(semuaX.length * 0.1)] ?? semuaX[0];

    // Urutkan dari atas ke bawah (Y menurun), lalu kiri ke kanan (X menaik)
    items.sort((a, b) => {
      const yA = a.transform![5];
      const yB = b.transform![5];
      if (Math.abs(yA - yB) > 4) return yB - yA;
      return a.transform![4] - b.transform![4];
    });

    const hasilBaris: string[] = [];
    let barisSekarang: PdfTextItem[] = [];
    let ySekarang: number | null = null;

    const tutupBaris = (yBerikutnya: number | null) => {
      if (barisSekarang.length === 0) return;
      barisSekarang.sort((a, b) => a.transform![4] - b.transform![4]);

      const xAwal = barisSekarang[0].transform![4];
      const selisihIndent = Math.max(0, xAwal - marginKiri);
      const levelIndent = selisihIndent > 10 ? Math.min(8, Math.round(selisihIndent / 14)) : 0;
      const indentasi = "  ".repeat(levelIndent);

      let teksBaris = "";
      let akhirX = -Infinity;
      for (const seg of barisSekarang) {
        const x = seg.transform![4];
        const kata = seg.str!.trim();
        if (teksBaris && x - akhirX > 3) {
          teksBaris += " ";
        }
        teksBaris += kata;
        akhirX = x + (seg.width || kata.length * 4);
      }
      hasilBaris.push(indentasi + teksBaris.trim());

      if (ySekarang !== null && yBerikutnya !== null && ySekarang - yBerikutnya > 19) {
        hasilBaris.push("");
      }
      barisSekarang = [];
    };

    for (const item of items) {
      const y = item.transform![5];
      if (ySekarang === null) {
        ySekarang = y;
        barisSekarang.push(item);
      } else if (Math.abs(ySekarang - y) <= 4) {
        barisSekarang.push(item);
      } else {
        tutupBaris(y);
        ySekarang = y;
        barisSekarang.push(item);
      }
    }
    tutupBaris(null);

    teks += `${hasilBaris.join("\n")}\n\n`;
  }
  if (jumlahHalaman > MAKS_HALAMAN_TEKS) {
    teks += `[Ekstraksi dibatasi ${MAKS_HALAMAN_TEKS} halaman pertama]\n`;
  }
  await tugas.destroy();
  return { teks, halaman: jumlahHalaman };
}

export async function ekstrakTeksPdf(
  data: Uint8Array,
  opsi?: { batasWaktuOcrMs?: number },
): Promise<HasilEkstraksi> {
  const cadangan = data.slice();
  let teks = "";
  let halaman = 0;
  try {
    const hasil = await teksLapisanPdf(data);
    teks = hasil.teks;
    halaman = hasil.halaman;
  } catch {
    teks = "";
  }

  // Rapikan spasi ganda di dalam isi baris tanpa menghapus spasi indentasi di awal baris
  const bersih = teks
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.replace(/^(\s*)(.*)$/, (_, spasi, isi) => spasi + isi.replace(/[ \t]+/g, " ").trimEnd()))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  const pindai = bersih.replace(/\s/g, "").length < 120;

  if (!pindai) {
    return { teks: bersih, halaman, kemungkinanPindai: false, sumberOcr: false };
  }

  const batasOcr = opsi?.batasWaktuOcrMs ?? Number.POSITIVE_INFINITY;
  if (batasOcr <= 0) {
    return { teks: bersih, halaman, kemungkinanPindai: true, sumberOcr: false };
  }

  try {
    const hasilOcr = await ocrPdf(cadangan, batasOcr);
    if (hasilOcr.replace(/\s/g, "").length >= 20) {
      return { teks: hasilOcr, halaman: halaman || 1, kemungkinanPindai: true, sumberOcr: true };
    }
  } catch (error) {
    console.error("OCR gagal", error);
  }

  return { teks: bersih, halaman, kemungkinanPindai: true, sumberOcr: false };
}
