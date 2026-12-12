import PDFDocument from "pdfkit";
import { bacaBerkas } from "@/lib/storage";
import { formatTanggal } from "@/lib/format";
import { UKURAN_KERTAS, type Kertas } from "@/lib/config";
import { FORMAT_DEFAULT, fontPdf, paragrafSiap, type FormatSurat } from "@/lib/formatSurat";

export type KopSurat = {
  instansi: string;
  subInstansi?: string | null;
  alamat?: string | null;
  kontak?: string | null;
  gambarPath?: string | null;
};

export type PejabatSurat = {
  nama: string;
  jabatan: string;
  nomorInduk?: string | null;
  ttdPath?: string | null;
  stempelPath?: string | null;
};

export type DataSurat = {
  kertas: Kertas;
  kota: string;
  tanggal: Date;
  nomor: string;
  lampiran?: string;
  perihal: string;
  tujuan: string[];
  paragraf: string[];
  format?: FormatSurat;
  kop: KopSurat | null;
  pejabat: PejabatSurat | null;
};

function gambarDari(relatif?: string | null) {
  return relatif ? bacaBerkas(relatif) : Promise.resolve(null);
}

/** pdfkit tidak membuka dimensi gambar lewat API publik, jadi dibaca dari header. */
function dimensiGambar(data: Buffer): { lebar: number; tinggi: number } | null {
  if (data.length > 24 && data[0] === 0x89 && data[1] === 0x50) {
    return { lebar: data.readUInt32BE(16), tinggi: data.readUInt32BE(20) };
  }
  if (data.length > 4 && data[0] === 0xff && data[1] === 0xd8) {
    let i = 2;
    while (i < data.length - 9) {
      if (data[i] !== 0xff) {
        i += 1;
        continue;
      }
      const penanda = data[i + 1];
      if (penanda >= 0xc0 && penanda <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(penanda)) {
        return { tinggi: data.readUInt16BE(i + 5), lebar: data.readUInt16BE(i + 7) };
      }
      i += 2 + data.readUInt16BE(i + 2);
    }
  }
  return null;
}

export async function buatPdf(data: DataSurat): Promise<Buffer> {
  const ukuran = UKURAN_KERTAS[data.kertas];
  const margin = { top: 48, bottom: 56, left: 58, right: 50 };
  const doc = new PDFDocument({
    size: [ukuran.lebar, ukuran.tinggi],
    margins: margin,
    info: {
      Title: `Surat ${data.nomor}`,
      Author: data.kop?.instansi ?? "Sekpim",
      Subject: data.perihal,
    },
  });

  const potongan: Buffer[] = [];
  doc.on("data", (bagian: Buffer) => potongan.push(bagian));
  const selesai = new Promise<Buffer>((resolve) => {
    doc.on("end", () => resolve(Buffer.concat(potongan)));
  });

  const kiri = margin.left;
  const kanan = ukuran.lebar - margin.right;
  const lebarIsi = kanan - kiri;

  // --- Kop surat ---
  let y = margin.top;
  let kopBergambar = false;
  const kopGambar = await gambarDari(data.kop?.gambarPath);
  if (kopGambar) {
    try {
      const ukuranGambar = dimensiGambar(kopGambar);
      const lebar = lebarIsi;
      const tinggi = ukuranGambar
        ? Math.min(150, (ukuranGambar.tinggi / ukuranGambar.lebar) * lebar)
        : lebar / 4;
      doc.image(kopGambar, kiri, y, { width: lebar, height: tinggi });
      y += tinggi;
      kopBergambar = true;
    } catch {
      y = tulisKopTeks(doc, data.kop, kiri, y, lebarIsi);
    }
  } else {
    y = tulisKopTeks(doc, data.kop, kiri, y, lebarIsi);
  }

  if (!kopBergambar) {
    doc.strokeColor("#1c1a16").lineWidth(1.4).moveTo(kiri, y).lineTo(kanan, y).stroke();
    doc.lineWidth(0.6).moveTo(kiri, y + 4).lineTo(kanan, y + 4).stroke();
    y += 22;
  } else {
    y += 16;
  }

  // --- Tanggal ---
  doc.font("Helvetica").fontSize(11).fillColor("#1c1a16");
  doc.text(`${data.kota}, ${formatTanggal(data.tanggal)}`, kiri, y, { width: lebarIsi, align: "right" });
  y = doc.y + 9;

  // --- Nomor, lampiran, perihal ---
  const barisKepala: Array<[string, string]> = [
    ["Nomor", data.nomor],
    ["Lampiran", data.lampiran || "-"],
    ["Perihal", data.perihal],
  ];
  const lebarLabel = 67.5;
  const lebarTitik = 11.25;
  let yKepala = y;
  for (const [label, isi] of barisKepala) {
    doc.font("Helvetica").fontSize(11).text(label, kiri, yKepala, { width: lebarLabel, continued: false });
    doc.text(":", kiri + lebarLabel, yKepala, { width: lebarTitik, align: "center" });
    doc.text(isi, kiri + lebarLabel + lebarTitik, yKepala, { width: lebarIsi - lebarLabel - lebarTitik });
    yKepala = doc.y + 1;
  }
  y = yKepala + 12;

  // --- Tujuan ---
  doc.font("Helvetica").fontSize(11);
  doc.text("Kepada Yth.", kiri, y, { width: lebarIsi });
  for (const baris of data.tujuan) {
    doc.text(baris, kiri + 14, doc.y, { width: lebarIsi - 14 });
  }
  doc.text("di tempat", kiri + 14, doc.y, { width: lebarIsi - 14 });
  y = doc.y + 18;

  // --- Badan surat ---
  const format = data.format ?? FORMAT_DEFAULT;
  const mmKePt = 2.834645669;
  const lineGap = Math.max(0, (format.lineSpacing - 1) * format.fontSize * 1.2);
  doc.font(fontPdf(format)).fontSize(format.fontSize).fillColor("#1c1a16");
  for (const paragraf of paragrafSiap(data.paragraf, format)) {
    doc.text(paragraf, kiri, doc.y, {
      width: lebarIsi,
      align: "justify",
      lineGap,
      paragraphGap: format.paragraphSpacing,
      underline: format.underline,
    });
  }

  // --- Tanda tangan ---
  const lebarTtd = 230;
  let yTtd = doc.y + 18;
  if (yTtd > ukuran.tinggi - margin.bottom - 190) {
    doc.addPage();
    yTtd = doc.y;
  }
  const xTtd = kanan - lebarTtd;

  if (data.pejabat) {
    const stempel = await gambarDari(data.pejabat.stempelPath);
    const ttd = await gambarDari(data.pejabat.ttdPath);

    doc.font("Helvetica").fontSize(11).fillColor("#1c1a16");
    doc.text("Hormat kami,", xTtd, yTtd, { width: lebarTtd });
    let yJabatan = doc.y + 2;
    doc.text(data.pejabat.jabatan, xTtd, yJabatan, { width: lebarTtd });
    yJabatan = doc.y + 8;

    if (stempel) {
      try {
        doc.save();
        doc.opacity(0.9);
        doc.image(stempel, xTtd - 46 + format.stempelX * mmKePt, yJabatan + 6 + format.stempelY * mmKePt, { fit: [96, 96] });
        doc.restore();
      } catch {
        /* stempel tidak terbaca */
      }
    }
    if (ttd) {
      try {
        doc.image(ttd, xTtd + 24 + format.ttdX * mmKePt, yJabatan + 4 + format.ttdY * mmKePt, { fit: [140, 62] });
      } catch {
        /* tanda tangan tidak terbaca */
      }
    }

    const yNama = yJabatan + 58;
    doc.font("Helvetica-Bold").fontSize(10.5).text(data.pejabat.nama, xTtd, yNama, {
      width: lebarTtd + 6,
    });
    doc.moveTo(xTtd, doc.y + 1).lineTo(xTtd + lebarTtd + 6, doc.y + 1).strokeColor("#1c1a16").lineWidth(0.7).stroke();
    if (data.pejabat.nomorInduk) {
      doc.font("Helvetica").fontSize(10.5).text(data.pejabat.nomorInduk, xTtd, doc.y + 3, { width: lebarTtd });
    }
  }

  doc.end();
  return selesai;
}

function tulisKopTeks(
  doc: PDFKit.PDFDocument,
  kop: KopSurat | null,
  kiri: number,
  yAwal: number,
  lebar: number,
): number {
  if (!kop) return yAwal;
  let y = yAwal;
  doc.font("Helvetica-Bold").fontSize(16).fillColor("#1c1a16");
  doc.text(kop.instansi.toUpperCase(), kiri, y, { width: lebar, align: "center" });
  y = doc.y + 1;

  if (kop.subInstansi) {
    doc.font("Helvetica-Bold").fontSize(11.5);
    doc.text(kop.subInstansi.toUpperCase(), kiri, y, { width: lebar, align: "center" });
    y = doc.y + 1;
  }
  const alamat = [kop.alamat, kop.kontak].filter(Boolean).join("  |  ");
  if (alamat) {
    doc.font("Helvetica").fontSize(8.5).fillColor("#4a453c");
    doc.text(alamat, kiri, y + 2, { width: lebar, align: "center", lineGap: 1 });
    y = doc.y + 2;
  }
  return y + 4;
}
