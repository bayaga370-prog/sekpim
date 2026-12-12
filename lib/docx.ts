import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  Paragraph,
  TabStopType,
  TextRun,
} from "docx";
import { bacaBerkas } from "@/lib/storage";
import { formatTanggal } from "@/lib/format";
import { UKURAN_KERTAS } from "@/lib/config";
import { FORMAT_DEFAULT, paragrafSiap } from "@/lib/formatSurat";
import type { DataSurat } from "@/lib/pdf";


function ukuranGambar(data: Buffer, tipe: "png" | "jpg", maxWidth: number, maxHeight: number) {
  // docx tidak membaca dimensi; pakai rasio aman 3:1 untuk kop dan ttd.
  const width = maxWidth;
  const height = Math.min(maxHeight, Math.round(width / 3));
  return { data, type: tipe, transformation: { width, height } } as const;
}

function paragrafTeks(teks: string, opsi: { bold?: boolean; align?: (typeof AlignmentType)[keyof typeof AlignmentType]; size?: number; before?: number } = {}) {
  return new Paragraph({
    alignment: opsi.align ?? AlignmentType.LEFT,
    spacing: { before: opsi.before ?? 0, after: 0, line: 264 },
    children: [new TextRun({ text: teks, bold: opsi.bold, size: opsi.size ?? 22 })],
  });
}

export async function buatDocx(data: DataSurat): Promise<Buffer> {
  const anak: Paragraph[] = [];
  const kopGambar = data.kop?.gambarPath ? await bacaBerkas(data.kop.gambarPath) : null;

  if (kopGambar) {
    const tipe = data.kop?.gambarPath?.toLowerCase().endsWith(".png") ? "png" : "jpg";
    anak.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 120 },
        children: [new ImageRun(ukuranGambar(kopGambar, tipe, 620, 140))],
      }),
    );
  } else if (data.kop) {
    anak.push(
      paragrafTeks(data.kop.instansi.toUpperCase(), { bold: true, align: AlignmentType.CENTER, size: 30 }),
      paragrafTeks((data.kop.subInstansi ?? "").toUpperCase(), { bold: true, align: AlignmentType.CENTER, size: 24 }),
      paragrafTeks([data.kop.alamat, data.kop.kontak].filter(Boolean).join("  |  "), {
        align: AlignmentType.CENTER,
        size: 17,
      }),
    );
  }

  anak.push(
    new Paragraph({
      spacing: { before: 80, after: 200 },
      border: {
        bottom: { style: BorderStyle.DOUBLE, size: 8, color: "1C1A16", space: 4 },
      },
      children: [new TextRun({ text: "", size: 8 })],
    }),
  );

  anak.push(
    paragrafTeks(`${data.kota}, ${formatTanggal(data.tanggal)}`, { align: AlignmentType.RIGHT, before: 180 }),
    new Paragraph({ spacing: { after: 160 }, children: [] }),
  );

  // Baris 1: Nomor (kiri), titik dua (center), isi nomor (left), Tanggal (right)
  anak.push(
    new Paragraph({
      spacing: { after: 40, line: 264 },
      tabStops: [
        { type: TabStopType.LEFT, position: 1100 },
        { type: TabStopType.CENTER, position: 1388 },
        { type: TabStopType.LEFT, position: 1500 },
        { type: TabStopType.RIGHT, position: 1600 },
      ],
      children: [
        new TextRun({ text: "Nomor", size: 22 }),
        new TextRun({ text: ":", size: 22 }),
        new TextRun({ text: data.nomor || "____/____/____", size: 22 }),
        new TextRun({ text: data.kota + ", " + formatTanggal(data.tanggal), size: 22 }),
      ],
    }),
  );

  // Baris 2: Lampiran (kiri), titik dua (center), isi (left), kosong (right)
  anak.push(
    new Paragraph({
      spacing: { after: 40, line: 264 },
      tabStops: [
        { type: TabStopType.LEFT, position: 1100 },
        { type: TabStopType.CENTER, position: 1388 },
        { type: TabStopType.LEFT, position: 1500 },
        { type: TabStopType.RIGHT, position: 1600 },
      ],
      children: [
        new TextRun({ text: "Lampiran", size: 22 }),
        new TextRun({ text: ":", size: 22 }),
        new TextRun({ text: data.lampiran || "-", size: 22 }),
        new TextRun({ text: "", size: 22 }),
      ],
    }),
  );

  // Baris 3: Perihal (kiri), titik dua (center), isi (left), kosong (right)
  anak.push(
    new Paragraph({
      spacing: { after: 40, line: 264 },
      tabStops: [
        { type: TabStopType.LEFT, position: 1100 },
        { type: TabStopType.CENTER, position: 1388 },
        { type: TabStopType.LEFT, position: 1500 },
        { type: TabStopType.RIGHT, position: 1600 },
      ],
      children: [
        new TextRun({ text: "Perihal", size: 22 }),
        new TextRun({ text: ":", size: 22 }),
        new TextRun({ text: data.perihal, size: 22 }),
        new TextRun({ text: "", size: 22 }),
      ],
    }),
  );

  anak.push(new Paragraph({ spacing: { after: 200 }, children: [] }));
  anak.push(paragrafTeks("Kepada Yth."));
  for (const baris of data.tujuan) {
    anak.push(
      new Paragraph({
        spacing: { after: 0, line: 264 },
        children: [new TextRun({ text: baris, size: 22 })],
      }),
    );
  }
  anak.push(
    new Paragraph({
      spacing: { after: 240, line: 264 },
      children: [new TextRun({ text: "di tempat", size: 22 })],
    }),
  );

  const format = data.format ?? FORMAT_DEFAULT;
  const spasiBaris = Math.round(format.lineSpacing * 240);
  const paragrafDipisah = data.paragraf.flatMap((isi) => isi.split("\n").map((baris) => baris.trim()).filter(Boolean));
  for (const isi of paragrafSiap(paragrafDipisah, format)) {
    anak.push(
      new Paragraph({
        alignment: AlignmentType.JUSTIFIED,
        spacing: { after: Math.round(format.paragraphSpacing * 20), line: spasiBaris },
        children: [
          new TextRun({
            text: isi,
            font: format.fontFamily,
            size: Math.round(format.fontSize * 2),
            bold: format.bold,
            italics: format.italic,
            underline: format.underline ? {} : undefined,
          }),
        ],
      }),
    );
  }

  if (data.pejabat) {
   anak.push(new Paragraph({ spacing: { after: 120 }, children: [] }));
    anak.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 0 },
        children: [new TextRun({ text: data.pejabat.nama, bold: true, size: 22, underline: {} })],
      }),
    );
    anak.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 40 },
        children: [new TextRun({ text: "NBM. : " + data.pejabat.nomorInduk, size: 21 })],
      }),
    );

    const ttd = data.pejabat.ttdPath ? await bacaBerkas(data.pejabat.ttdPath) : null;
    if (ttd) {
      const tipe = data.pejabat.ttdPath?.toLowerCase().endsWith(".png") ? "png" : "jpg";
      anak.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 100 },
          children: [new ImageRun(ukuranGambar(ttd, tipe, 220, 80))],
        }),
      );
    } else {
      anak.push(new Paragraph({ spacing: { after: 400 }, children: [] }));
    }

    anak.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 200 },
        children: [new TextRun({ text: data.pejabat.jabatan, size: 22 })],
      }),
    );
  }

  const ukuran = UKURAN_KERTAS[data.kertas];
  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              width: Math.round(ukuran.lebar * 20),
              height: Math.round(ukuran.tinggi * 20),
            },
            margin: { top: 960, bottom: 1120, left: 1160, right: 1000 },
          },
        },
        children: anak,
      },
    ],
    styles: {
      default: { document: { run: { font: "Arial", size: 22 } } },
    },
  });

  return Packer.toBuffer(doc);
}
