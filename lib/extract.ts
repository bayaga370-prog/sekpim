import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { ocrPdf } from "@/lib/ocr";

export type HasilEkstraksi = {
  teks: string;
  halaman: number;
  kemungkinanPindai: boolean;
  sumberOcr: boolean;
};

async function teksLapisanPdf(data: Uint8Array): Promise<{ teks: string; halaman: number }> {
  const dokumen = await getDocument({ data, useSystemFonts: true }).promise;
  let teks = "";
  for (let i = 1; i <= dokumen.numPages; i += 1) {
    const halaman = await dokumen.getPage(i);
    const isi = await halaman.getTextContent();
    const baris: string[] = [];
    let barisSekarang = "";
    for (const item of isi.items as Array<{ str?: string; hasEOL?: boolean }>) {
      if (typeof item.str !== "string") continue;
      barisSekarang += item.str;
      if (item.hasEOL) {
        baris.push(barisSekarang);
        barisSekarang = "";
      }
    }
    if (barisSekarang.trim()) baris.push(barisSekarang);
    teks += `${baris.join("\n")}\n\n`;
  }
  const jumlah = dokumen.numPages;
  await dokumen.destroy();
  return { teks, halaman: jumlah };
}

/**
 * Ambil teks dari PDF. Bila lapisan teks kosong (hasil pindai), halaman
 * diraster lalu dibaca dengan OCR supaya arah, jenis, nomor, dan pengirim
 * tetap bisa diklasifikasi.
 */
export async function ekstrakTeksPdf(data: Uint8Array): Promise<HasilEkstraksi> {
  // pdf.js memindahkan buffer aslinya saat membaca, jadi simpan salinan dulu.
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

  const bersih = teks.replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  const pindai = bersih.replace(/\s/g, "").length < 120;

  if (!pindai) {
    // Bersihkan hanya ganti spasi gaba di dalam baris, simpan \n di akhir baris
    const bersihFinal = teks.replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
    return { teks: bersihFinal, halaman, kemungkinanPindai: false, sumberOcr: false };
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
