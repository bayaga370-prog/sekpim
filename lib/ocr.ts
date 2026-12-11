import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const BATAS_WAKTU_MS = 120_000;

/**
 * OCR dijalankan di proses terpisah (`scripts/ocr-pdf.mjs`) supaya canvas dan
 * model Tesseract tidak masuk ke bundle Next dan tidak memblokir server.
 */
export async function ocrPdf(data: Uint8Array): Promise<string> {
  const folder = await mkdtemp(path.join(os.tmpdir(), "sekpim-ocr-"));
  const berkas = path.join(folder, "masukan.pdf");
  await writeFile(berkas, data);

  try {
    return await new Promise<string>((resolve, reject) => {
      const anak = spawn(process.execPath, [path.join(process.cwd(), "scripts", "ocr-pdf.mjs"), berkas], {
        cwd: process.cwd(),
        env: process.env,
        stdio: ["ignore", "pipe", "pipe"],
      });

      const keluaran: Buffer[] = [];
      const galat: Buffer[] = [];
      const pengatur = setTimeout(() => {
        anak.kill("SIGKILL");
        reject(new Error("OCR melewati batas waktu"));
      }, BATAS_WAKTU_MS);

      anak.stdout.on("data", (bagian: Buffer) => keluaran.push(bagian));
      anak.stderr.on("data", (bagian: Buffer) => galat.push(bagian));
      anak.on("error", (error) => {
        clearTimeout(pengatur);
        reject(error);
      });
      anak.on("close", (kode) => {
        clearTimeout(pengatur);
        if (kode === 0) resolve(Buffer.concat(keluaran).toString("utf8").trim());
        else reject(new Error(`OCR gagal: ${Buffer.concat(galat).toString("utf8").slice(0, 300)}`));
      });
    });
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
