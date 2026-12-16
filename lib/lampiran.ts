import PDFDocument from "pdfkit";
import sharp from "sharp";
import { ekstrakTeksPdf } from "@/lib/extract";
import type { EkstensiBerkas } from "@/lib/upload";
import type { TipeLampiran } from "@/lib/kategori";

const MAKS_TEKS = 120_000;
const MAKS_PIKSEL_GAMBAR = 40_000_000;

/** Petakan ekstensi kanonis hasil validasi magic bytes ke tipe lampiran. */
export function tipeLampiranDariEkstensi(ekstensi: EkstensiBerkas): TipeLampiran {
  if (ekstensi === ".pdf") return "PDF";
  if (ekstensi === ".docx") return "DOCX";
  return "GAMBAR";
}

/** Bungkus gambar menjadi PDF satu halaman agar bisa dibaca pipeline PDF/OCR yang sama. */
async function gambarKePdf(buffer: Buffer): Promise<Buffer> {
  const png = await sharp(buffer, { limitInputPixels: MAKS_PIKSEL_GAMBAR, failOn: "error" })
    .rotate()
    .png()
    .toBuffer();

  const doc = new PDFDocument({
    size: "A4",
    margin: 24,
    info: { Title: "Lampiran agenda", Creator: "Sekpim" },
  });
  const potongan: Buffer[] = [];
  doc.on("data", (bagian: Buffer) => potongan.push(bagian));
  const selesai = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(potongan)));
    doc.on("error", reject);
  });
  doc.image(png, 24, 24, { fit: [547, 794], align: "center", valign: "center" });
  doc.end();
  return selesai;
}

/**
 * Ambil teks lampiran untuk pengindeksan pencarian.
 * PDF memakai ekstrakTeksPdf langsung; gambar dibungkus jadi PDF lalu memakai
 * ekstrakTeksPdf (yang otomatis menjalankan OCR untuk halaman pindai).
 * DOCX belum diindeks isinya.
 */
export async function ekstrakTeksLampiran(buffer: Buffer, tipe: TipeLampiran): Promise<string> {
  if (tipe === "DOCX") return "";
  try {
    const data = tipe === "GAMBAR" ? await gambarKePdf(buffer) : buffer;
    const hasil = await ekstrakTeksPdf(new Uint8Array(data));
    return hasil.teks.trim().slice(0, MAKS_TEKS);
  } catch (error) {
    console.error("Ekstraksi teks lampiran gagal", error);
    return "";
  }
}
