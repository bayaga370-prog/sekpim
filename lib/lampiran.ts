import { inflateRawSync } from "node:zlib";
import PDFDocument from "pdfkit";
import sharp from "sharp";
import { ekstrakTeksPdf } from "@/lib/extract";
import type { EkstensiBerkas } from "@/lib/upload";
import type { TipeLampiran } from "@/lib/kategori";

const MAKS_TEKS = 120_000;
const MAKS_PIKSEL_GAMBAR = 40_000_000;
const MAKS_ENTRI_ZIP = 2048;
const MAKS_XML_DOCX = 10 * 1024 * 1024;

/** Petakan ekstensi kanonis hasil validasi magic bytes ke tipe lampiran. */
export function tipeLampiranDariEkstensi(ekstensi: EkstensiBerkas): TipeLampiran {
  if (ekstensi === ".pdf") return "PDF";
  if (ekstensi === ".docx") return "DOCX";
  return "GAMBAR";
}

/** Bungkus gambar menjadi PDF satu halaman agar bisa dibaca pipeline PDF/OCR yang sama. */
export async function gambarKePdf(buffer: Buffer): Promise<Buffer> {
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

type EntriZip = { nama: string; metode: number; ukuranPadat: number; ukuranAsli: number; offsetLokal: number };

function cariEocd(data: Buffer): number {
  const mulai = Math.max(0, data.length - 65_557);
  for (let i = data.length - 22; i >= mulai; i -= 1) {
    if (data.readUInt32LE(i) === 0x06054b50) return i;
  }
  return -1;
}

/** Baca daftar entri central directory tanpa mengekstrak seluruh arsip. */
function daftarEntriZip(data: Buffer): EntriZip[] | null {
  if (data.length < 22) return null;
  const eocd = cariEocd(data);
  if (eocd < 0) return null;
  const jumlah = data.readUInt16LE(eocd + 10);
  const ukuranDirektori = data.readUInt32LE(eocd + 12);
  const offsetDirektori = data.readUInt32LE(eocd + 16);
  if (jumlah === 0 || jumlah > MAKS_ENTRI_ZIP) return null;
  if (offsetDirektori + ukuranDirektori > data.length) return null;

  const entri: EntriZip[] = [];
  let posisi = offsetDirektori;
  for (let i = 0; i < jumlah; i += 1) {
    if (posisi + 46 > data.length || data.readUInt32LE(posisi) !== 0x02014b50) return null;
    const metode = data.readUInt16LE(posisi + 10);
    const ukuranPadat = data.readUInt32LE(posisi + 20);
    const ukuranAsli = data.readUInt32LE(posisi + 24);
    const panjangNama = data.readUInt16LE(posisi + 28);
    const panjangExtra = data.readUInt16LE(posisi + 30);
    const panjangKomentar = data.readUInt16LE(posisi + 32);
    const offsetLokal = data.readUInt32LE(posisi + 42);
    const akhirNama = posisi + 46 + panjangNama;
    if (akhirNama > data.length) return null;
    const nama = data.subarray(posisi + 46, akhirNama).toString("utf8");
    entri.push({ nama, metode, ukuranPadat, ukuranAsli, offsetLokal });
    posisi = akhirNama + panjangExtra + panjangKomentar;
  }
  return entri;
}

function bacaEntriZip(data: Buffer, entri: EntriZip): Buffer | null {
  if (entri.ukuranAsli > MAKS_XML_DOCX || entri.ukuranPadat > MAKS_XML_DOCX) return null;
  const lokal = entri.offsetLokal;
  if (lokal + 30 > data.length || data.readUInt32LE(lokal) !== 0x04034b50) return null;
  const panjangNama = data.readUInt16LE(lokal + 26);
  const panjangExtra = data.readUInt16LE(lokal + 28);
  const mulai = lokal + 30 + panjangNama + panjangExtra;
  const selesai = mulai + entri.ukuranPadat;
  if (selesai > data.length) return null;
  const isi = data.subarray(mulai, selesai);
  if (entri.metode === 0) return isi;
  if (entri.metode === 8) {
    try {
      const hasil = inflateRawSync(isi, { maxOutputLength: MAKS_XML_DOCX });
      return Buffer.from(hasil);
    } catch {
      return null;
    }
  }
  return null;
}

function dekodeEntitasXml(teks: string): string {
  return teks.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_, kode: string) => {
    if (kode === "amp") return "&";
    if (kode === "lt") return "<";
    if (kode === "gt") return ">";
    if (kode === "quot") return '"';
    if (kode === "apos") return "'";
    const angka = kode.startsWith("#x") ? parseInt(kode.slice(2), 16) : parseInt(kode.slice(1), 10);
    if (!Number.isFinite(angka) || angka < 32 || angka > 0x10ffff) return " ";
    return String.fromCodePoint(angka);
  });
}

/** Ambil teks paragraf dari XML OOXML (word/document.xml, header, footer). */
function teksDariXmlDocx(xml: string): string {
  const denganTeks = xml
    .replace(/<w:t\b[^>]*>([^<]*)<\/w:t>/g, (_, isi: string) => dekodeEntitasXml(isi))
    .replace(/<w:tab\b[^>]*\/>/g, "\t")
    .replace(/<w:br\b[^>]*\/>|<w:cr\b[^>]*\/>/g, "\n")
    .replace(/<\/w:p>/g, "\n")
    .replace(/<\/w:tr>/g, "\n")
    .replace(/<\/w:tc>/g, "\t")
    .replace(/<[^>]+>/g, "");
  return dekodeEntitasXml(denganTeks)
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function ekstrakTeksDocx(buffer: Buffer): string {
  const entri = daftarEntriZip(buffer);
  if (!entri) return "";
  const urutan = entri.filter(
    (item) =>
      item.nama === "word/document.xml" ||
      /^word\/(header|footer)\d*\.xml$/.test(item.nama),
  );
  urutan.sort((a, b) => {
    if (a.nama === "word/document.xml") return -1;
    if (b.nama === "word/document.xml") return 1;
    return a.nama.localeCompare(b.nama);
  });
  let total = "";
  for (const item of urutan) {
    const isi = bacaEntriZip(buffer, item);
    if (!isi) continue;
    const teks = teksDariXmlDocx(isi.toString("utf8"));
    if (!teks) continue;
    total += `${teks}\n\n`;
    if (total.length >= MAKS_TEKS) break;
  }
  return total.trim().slice(0, MAKS_TEKS);
}

/**
 * Ambil teks lampiran untuk pengindeksan pencarian.
 * PDF memakai ekstrakTeksPdf langsung; gambar dibungkus jadi PDF lalu memakai
 * ekstrakTeksPdf (yang otomatis menjalankan OCR untuk halaman pindai); DOCX
 * dibaca dari arsip ZIP OOXML (word/document.xml dan header/footer).
 */
export async function ekstrakTeksLampiran(buffer: Buffer, tipe: TipeLampiran): Promise<string> {
  try {
    if (tipe === "DOCX") return ekstrakTeksDocx(buffer);
    const data = tipe === "GAMBAR" ? await gambarKePdf(buffer) : buffer;
    const hasil = await ekstrakTeksPdf(new Uint8Array(data));
    return hasil.teks.trim().slice(0, MAKS_TEKS);
  } catch (error) {
    console.error("Ekstraksi teks lampiran gagal", error);
    return "";
  }
}
