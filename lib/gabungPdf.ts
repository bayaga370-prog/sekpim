import { PDFDocument } from "pdf-lib";
import { gambarKePdf } from "@/lib/lampiran";

export type LampiranPdf = { nama: string; tipe: string; buffer: Buffer };

/**
 * Gabungkan lampiran ke PDF surat: halaman surat dulu, lalu tiap lampiran
 * berurutan. Lampiran rusak atau terenkripsi dilewati agar surat tetap terbit.
 */
export async function gabungLampiranPdf(dasar: Buffer, lampiran: LampiranPdf[]): Promise<Buffer> {
  if (lampiran.length === 0) return dasar;

  const hasil = await PDFDocument.load(dasar, { ignoreEncryption: true });
  for (const item of lampiran) {
    try {
      const isiPdf = item.tipe === "PDF" ? item.buffer : await gambarKePdf(item.buffer);
      const sumber = await PDFDocument.load(isiPdf, { ignoreEncryption: true });
      const halaman = await hasil.copyPages(sumber, sumber.getPageIndices());
      for (const hal of halaman) hasil.addPage(hal);
    } catch (error) {
      console.error("Gagal menggabungkan lampiran PDF", item.nama, error);
    }
  }

  return Buffer.from(await hasil.save());
}
