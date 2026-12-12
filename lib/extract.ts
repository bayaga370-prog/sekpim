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

async function teksLapisanPdf(data: Uint8Array): Promise<{ teks: string; halaman: number }> {
  const dokumen = await getDocument({ data, useSystemFonts: true }).promise;
  let teks = "";
  for (let i = 1; i <= dokumen.numPages; i += 1) {
    const halaman = await dokumen.getPage(i);
    const isi = await halaman.getTextContent();
    const items = (isi.items as PdfTextItem[]).filter(
      (it) => typeof it.str === "string" && it.str.trim().length > 0 && Array.isArray(it.transform)
    );

    // Urutkan teks dari atas ke bawah (koordinat Y menurun), lalu kiri ke kanan (koordinat X menaik)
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
      hasilBaris.push(teksBaris.trim());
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
  const jumlah = dokumen.numPages;
  await dokumen.destroy();
  return { teks, halaman: jumlah };
}

/**
 * Ambil teks dari PDF dengan mempertahankan baris baru dan jarak paragraf.
 * Bila lapisan teks kosong (hasil pindai), halaman dibaca menggunakan OCR.
 */
export async function ekstrakTeksPdf(data: Uint8Array): Promise<HasilEkstraksi> {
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

  const bersih = teks.replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  const pindai = bersih.replace(/\s/g, "").length < 120;

  if (!pindai) {
    return { teks: bersih, halaman, kemungkinanPindai: false, sumberOcr: false };
  }

  try {
    const hasilOcr = await ocrPdf(cadangan);
    if (hasilOcr.replace(/\s/g, "").length >= 20) {
      return { teks: hasilOcr, halaman: halaman || 1, kemungkinanPindai: true, sumberOcr: true };
    }
  } catch (error) {
    console.error("OCR gagal", error);
  }

  return { teks: bersih, halaman, kemungkinanPindai: true, sumberOcr: false };
}
