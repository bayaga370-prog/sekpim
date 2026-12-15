// Pekerja OCR terpisah. Dipanggil oleh lib/ocr.ts lewat child process supaya
// rendering pdf.js dan model Tesseract tidak ikut di-bundle oleh Next.
import { readFileSync } from "node:fs";
import path from "node:path";
import { createCanvas } from "@napi-rs/canvas";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { createWorker } from "tesseract.js";

const MAKS_HALAMAN = 5;
const SKALA = 2;
const DIRECTORY_BAHASA = path.join(process.cwd(), "node_modules", "@tesseract.js-data", "ind", "4.0.0");

async function main() {
  const berkas = process.argv[2];
  if (!berkas) throw new Error("Path PDF tidak diberikan");

  const data = new Uint8Array(readFileSync(berkas));
  const tugas = getDocument({ data, useSystemFonts: true });
  const dokumen = await tugas.promise;
  const jumlahHalaman = dokumen.numPages;
  const jumlah = Math.min(jumlahHalaman, MAKS_HALAMAN);

  const gambar = [];
  for (let i = 1; i <= jumlah; i += 1) {
    const halaman = await dokumen.getPage(i);
    const viewport = halaman.getViewport({ scale: SKALA });
    const kanvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
    const konteks = kanvas.getContext("2d");
    // `canvas` wajib: tanpa itu pdf.js tidak menggambar apa pun ke kanvas Node.
    await halaman.render({ canvasContext: konteks, viewport, canvas: kanvas }).promise;
    gambar.push(kanvas.toBuffer("image/png"));
  }

  const worker = await createWorker("ind", 1, {
    langPath: DIRECTORY_BAHASA,
    cacheMethod: "none",
    gzip: true,
    logger: () => {},
  });

  const bagian = [];
  for (const halaman of gambar) {
    const { data: keluaran } = await worker.recognize(halaman);
    bagian.push(keluaran.text);
  }
  await worker.terminate();
  await tugas.destroy();

  if (jumlahHalaman > MAKS_HALAMAN) {
    bagian.push(`[OCR hanya membaca ${MAKS_HALAMAN} halaman pertama]`);
  }

  process.stdout.write(
    bagian
      .join("\n\n")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim(),
  );
}

main().catch((error) => {
  console.error(error?.message ?? error);
  process.exit(1);
});
