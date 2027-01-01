import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { gabungLampiranPdf } from "@/lib/gabungPdf";
import { gambarKePdf } from "@/lib/lampiran";
import { teksLampiran } from "@/lib/kategori";

async function pdfSatuHalaman(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  doc.addPage([595, 842]);
  return Buffer.from(await doc.save());
}

async function main() {
  const dasar = await pdfSatuHalaman();
  const pdfLampiran = await pdfSatuHalaman();
  const gambar = await sharp({
    create: { width: 40, height: 40, channels: 3, background: { r: 255, g: 255, b: 255 } },
  })
    .png()
    .toBuffer();

  const hasil = await gabungLampiranPdf(dasar, [
    { nama: "lampiran.pdf", tipe: "PDF", buffer: pdfLampiran },
    { nama: "foto.png", tipe: "GAMBAR", buffer: gambar },
  ]);
  const halaman = (await PDFDocument.load(hasil)).getPageCount();
  assert.equal(halaman, 3, `Jumlah halaman PDF harus 3, dapat ${halaman}`);

  // Lampiran rusak dilewati dan surat dasar tetap utuh.
  const rusak = await gabungLampiranPdf(dasar, [
    { nama: "rusak.pdf", tipe: "PDF", buffer: Buffer.from("bukan pdf") },
  ]);
  assert.equal((await PDFDocument.load(rusak)).getPageCount(), 1, "Lampiran rusak harus dilewati");

  // Gambar tunggal menjadi PDF satu halaman.
  const dariGambar = await PDFDocument.load(await gambarKePdf(gambar));
  assert.equal(dariGambar.getPageCount(), 1, "Gambar harus menjadi 1 halaman PDF");

  assert.equal(teksLampiran(0), undefined, "Tanpa lampiran, baris Lampiran kosong");
  assert.equal(teksLampiran(2), "2 (dua) berkas", "Dua lampiran ditulis dengan huruf");

  console.log("Uji lampiran surat lulus: 3 halaman, lampiran rusak dilewati, teks lampiran benar.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
