import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const BATAS_WAKTU_MS = 120_000;
const BATAS_KELUARAN_BYTE = 2 * 1024 * 1024;

/**
 * OCR dijalankan di proses terpisah (`scripts/ocr-pdf.mjs`) supaya canvas dan
 * model Tesseract tidak masuk ke bundle Next dan tidak memblokir server.
 */
export async function ocrPdf(data: Uint8Array, batasWaktuMs = BATAS_WAKTU_MS): Promise<string> {
  const batas = Math.max(1000, Math.min(Math.floor(batasWaktuMs), BATAS_WAKTU_MS));
  const folder = await mkdtemp(path.join(os.tmpdir(), "sekpim-ocr-"));
  const berkas = path.join(folder, "masukan.pdf");
  await writeFile(berkas, data);

  try {
    return await new Promise<string>((resolve, reject) => {
      const anak = spawn(process.execPath, [path.join(process.cwd(), "scripts", "ocr-pdf.mjs"), berkas], {
        cwd: process.cwd(),
        // Least privilege: proses OCR tidak perlu menerima DATABASE_URL atau secret lain.
        env: {
          PATH: process.env.PATH ?? "/usr/local/bin:/usr/bin:/bin",
          HOME: folder,
          TMPDIR: folder,
          LANG: "C.UTF-8",
          LC_ALL: "C.UTF-8",
          NODE_ENV: process.env.NODE_ENV ?? "production",
        },
        stdio: ["ignore", "pipe", "pipe"],
      });

      const keluaran: Buffer[] = [];
      const galat: Buffer[] = [];
      let ukuranKeluaran = 0;
      let ukuranGalat = 0;
      const pengatur = setTimeout(() => {
        anak.kill("SIGKILL");
        reject(new Error("OCR melewati batas waktu"));
      }, batas);

      anak.stdout.on("data", (bagian: Buffer) => {
        ukuranKeluaran += bagian.length;
        if (ukuranKeluaran > BATAS_KELUARAN_BYTE) {
          anak.kill("SIGKILL");
          reject(new Error("Keluaran OCR terlalu besar"));
          return;
        }
        keluaran.push(bagian);
      });
      anak.stderr.on("data", (bagian: Buffer) => {
        if (ukuranGalat >= 64 * 1024) return;
        ukuranGalat += bagian.length;
        galat.push(bagian);
      });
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
