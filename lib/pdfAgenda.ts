import PDFDocument from "pdfkit";
import { bacaBerkas } from "@/lib/storage";
import { dimensiGambar } from "@/lib/pdf";
import { formatJam, formatTanggal, namaBulan } from "@/lib/format";
import { UKURAN_KERTAS } from "@/lib/config";
import { labelKategori } from "@/lib/kategori";

export type KopAgenda = {
  instansi: string;
  subInstansi?: string | null;
  alamat?: string | null;
  kontak?: string | null;
  logoPath?: string | null;
  gambarPath?: string | null;
};

export type LampiranAgendaPdf = {
  namaAsli: string;
  kategori: string;
  tipe: string;
  ukuran: number;
};

export type AgendaPdfItem = {
  id: number;
  tanggalJam: Date;
  keteranganAcara: string;
  tempat: string;
  penanggungJawab: string;
  pimpinan: string | null;
  lampiran: LampiranAgendaPdf[];
};

export type DataAgendaList = {
  kop: KopAgenda | null;
  items: AgendaPdfItem[];
  filter: string;
  dicetakOleh: string;
  dicetakPada: Date;
};

export type DataAgendaDetail = {
  kop: KopAgenda | null;
  agenda: AgendaPdfItem;
  dicetakOleh: string;
  dicetakPada: Date;
};

const A4 = UKURAN_KERTAS.A4;
const MM = 2.834645669;
const MARGIN = { top: 48, bottom: 56, left: 45, right: 43 };
const LEBAR = A4.lebar - MARGIN.left - MARGIN.right;
const BATAS_BAWAH = A4.tinggi - MARGIN.bottom;
const TINTA = "#1c1a33";
const TINTA_2 = "#55536b";
const TINTA_3 = "#74718c";
const GARIS = "#dddbe8";

export function kopDariMasterKop(kop: {
  instansi: string;
  subInstansi?: string | null;
  alamat?: string | null;
  kontak?: string | null;
  gambarPath?: string | null;
}): KopAgenda {
  return {
    instansi: kop.instansi,
    subInstansi: kop.subInstansi,
    alamat: kop.alamat,
    kontak: kop.kontak,
    gambarPath: kop.gambarPath,
  };
}

/** Cadangan bila belum ada kop aktif di menu Kop surat. */
export function kopDariPengaturan(pengaturan: {
  namaSitus: string;
  alamat?: string | null;
  telepon?: string | null;
  email?: string | null;
  logoPath?: string | null;
}): KopAgenda {
  const kontak = [pengaturan.telepon, pengaturan.email].filter(Boolean).join(" · ");
  return {
    instansi: pengaturan.namaSitus,
    alamat: pengaturan.alamat ?? null,
    kontak: kontak || null,
    logoPath: pengaturan.logoPath,
  };
}

function buatDokumen(judul: string, subjek: string, penulis: string) {
  const doc = new PDFDocument({
    size: [A4.lebar, A4.tinggi],
    margins: { ...MARGIN },
    bufferPages: true,
    info: { Title: judul, Author: penulis, Subject: subjek, Creator: "Sekpim" },
  });
  const potongan: Buffer[] = [];
  doc.on("data", (bagian: Buffer) => potongan.push(bagian));
  const selesai = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(potongan)));
    doc.on("error", reject);
  });
  return { doc, selesai };
}

/** Kop surat aktif: gambar kop penuh bila ada, atau teks dan garis ganda seperti di surat. */
async function tulisKop(doc: PDFKit.PDFDocument, kop: KopAgenda | null, yAwal: number): Promise<number> {
  const kanan = MARGIN.left + LEBAR;
  let y = yAwal;

  if (kop?.gambarPath) {
    const gambar = await bacaBerkas(kop.gambarPath);
    if (gambar) {
      try {
        const ukuran = dimensiGambar(gambar);
        const tinggi = ukuran ? Math.min(150, (ukuran.tinggi / ukuran.lebar) * LEBAR) : LEBAR / 4;
        doc.image(gambar, MARGIN.left, y, { width: LEBAR, height: tinggi });
        return y + tinggi + 16;
      } catch {
        /* gambar kop tidak terbaca, lanjut ke kop teks */
      }
    }
  }

  let kiriTeks = MARGIN.left;

  if (kop?.logoPath) {
    const logo = await bacaBerkas(kop.logoPath);
    if (logo) {
      try {
        doc.image(logo, MARGIN.left, y, { fit: [56, 56] });
        kiriTeks = MARGIN.left + 68;
      } catch {
        /* logo tidak terbaca, teks tetap di tengah penuh */
      }
    }
  }

  const lebarTeks = kanan - kiriTeks;
  const instansi = (kop?.instansi || "Sekpim").toUpperCase();
  doc.font("Helvetica-Bold").fontSize(14).fillColor(TINTA);
  doc.text(instansi, kiriTeks, y, { width: lebarTeks, align: "center" });
  y = doc.y + 1;

  if (kop?.subInstansi) {
    doc.font("Helvetica-Bold").fontSize(10.5).fillColor(TINTA);
    doc.text(kop.subInstansi.toUpperCase(), kiriTeks, y, { width: lebarTeks, align: "center" });
    y = doc.y + 1;
  }
  if (kop?.alamat) {
    doc.font("Helvetica").fontSize(8.5).fillColor(TINTA_2);
    doc.text(kop.alamat, kiriTeks, y, { width: lebarTeks, align: "center", lineGap: 1 });
    y = doc.y + 1;
  }
  if (kop?.kontak) {
    doc.font("Helvetica").fontSize(8.5).fillColor(TINTA_2);
    doc.text(kop.kontak, kiriTeks, y, { width: lebarTeks, align: "center", lineGap: 1 });
    y = doc.y + 1;
  }

  y = Math.max(y, kiriTeks > MARGIN.left ? yAwal + 58 : y) + 4;
  doc.strokeColor("#1c1a16").lineWidth(1.3).moveTo(MARGIN.left, y).lineTo(kanan, y).stroke();
  doc.lineWidth(0.5).moveTo(MARGIN.left, y + 4).lineTo(kanan, y + 4).stroke();
  return y + 15;
}

function tulisCatatanCetak(doc: PDFKit.PDFDocument, data: { dicetakOleh: string; dicetakPada: Date }): void {
  doc
    .font("Helvetica")
    .fontSize(8.5)
    .fillColor(TINTA_3)
    .text(
      `Dicetak ${formatTanggal(data.dicetakPada)}, ${formatJam(data.dicetakPada)} · oleh ${data.dicetakOleh}`,
      MARGIN.left,
      doc.y,
      { width: LEBAR, align: "center" },
    );
}

/** Nomor halaman di kaki setiap halaman. */
function tulisKakiHalaman(doc: PDFKit.PDFDocument, kiri: string): void {
  const { start, count } = doc.bufferedPageRange();
  for (let i = 0; i < count; i += 1) {
    doc.switchToPage(start + i);
    // Kaki halaman ditulis di bawah margin; tanpa ini PDFKit menambah halaman baru.
    doc.page.margins.bottom = 0;
    const y = A4.tinggi - 32;
    doc.font("Helvetica").fontSize(7.5).fillColor(TINTA_3);
    doc.text(kiri, MARGIN.left, y, { width: LEBAR / 2, align: "left", lineBreak: false });
    doc.text(`Halaman ${i + 1} dari ${count}`, MARGIN.left + LEBAR / 2, y, {
      width: LEBAR / 2,
      align: "right",
      lineBreak: false,
    });
  }
}

function formatUkuran(byte: number): string {
  if (byte >= 1024 * 1024) return `${(byte / (1024 * 1024)).toFixed(1)} MB`;
  if (byte >= 1024) return `${Math.round(byte / 1024)} KB`;
  return `${byte} B`;
}

const KOLOM = [
  { label: "No", mm: 7 },
  { label: "Tanggal", mm: 21 },
  { label: "Keterangan acara", mm: 42 },
  { label: "Tempat", mm: 24 },
  { label: "Pimpinan", mm: 24 },
  { label: "Penanggung jawab", mm: 25 },
  { label: "Lampiran", mm: 36 },
];

function gambarHeaderTabel(doc: PDFKit.PDFDocument, y: number): number {
  const tinggi = 18;
  doc.rect(MARGIN.left, y, LEBAR, tinggi).fill("#edecf7");
  doc.font("Helvetica-Bold").fontSize(7).fillColor(TINTA);
  let x = MARGIN.left;
  for (const kolom of KOLOM) {
    const lebar = kolom.mm * MM;
    doc.text(kolom.label, x + 4, y + 4.5, { width: lebar - 8 });
    x += lebar;
  }
  doc.strokeColor(GARIS).lineWidth(0.7).moveTo(MARGIN.left, y + tinggi).lineTo(MARGIN.left + LEBAR, y + tinggi).stroke();
  return y + tinggi;
}

function teksLampiran(a: AgendaPdfItem): string {
  if (a.lampiran.length === 0) return "-";
  const kategori = Array.from(new Set(a.lampiran.map((l) => labelKategori(l.kategori))));
  const nama = a.lampiran.map((l) => `• ${l.namaAsli}`);
  return [`${a.lampiran.length} berkas · ${kategori.join(", ")}`, ...nama].join("\n");
}

function teksPimpinan(a: AgendaPdfItem): string {
  return a.pimpinan?.trim() || "Belum diisi";
}

/** Buku Agenda Pimpinan: daftar agenda dengan rel tanggal di kolom kedua. */
export async function buatPdfAgendaList(data: DataAgendaList): Promise<Buffer> {
  const { doc, selesai } = buatDokumen("Buku Agenda Pimpinan", data.filter, data.kop?.instansi ?? "Sekpim");

  let y = await tulisKop(doc, data.kop, MARGIN.top);
  doc.font("Helvetica-Bold").fontSize(12.5).fillColor(TINTA);
  doc.text("BUKU AGENDA PIMPINAN", MARGIN.left, y, { width: LEBAR, align: "center" });
  y = doc.y + 3;
  tulisCatatanCetak(doc, data);
  y = doc.y + 1;
  doc.font("Helvetica").fontSize(8.5).fillColor(TINTA_3);
  doc.text(data.filter, MARGIN.left, y, { width: LEBAR, align: "center" });
  y = doc.y + 12;

  y = gambarHeaderTabel(doc, y);

  const lebarKolom = KOLOM.map((k) => k.mm * MM);
  const xKolom: number[] = [];
  let xJalan = MARGIN.left;
  for (const lebar of lebarKolom) {
    xKolom.push(xJalan);
    xJalan += lebar;
  }

  data.items.forEach((a, indeks) => {
    const d = new Date(a.tanggalJam);
    const hari = String(d.getDate());
    const bulan = `${namaBulan(d.getMonth()).slice(0, 3)} ${d.getFullYear()}`;
    const jam = formatJam(d);

    doc.font("Helvetica").fontSize(8);
    const tinggiIsi = [
      doc.heightOfString(a.keteranganAcara, { width: lebarKolom[2] - 8 }),
      doc.heightOfString(a.tempat, { width: lebarKolom[3] - 8 }),
      doc.heightOfString(teksPimpinan(a), { width: lebarKolom[4] - 8 }),
      doc.heightOfString(a.penanggungJawab, { width: lebarKolom[5] - 8 }),
      doc.heightOfString(teksLampiran(a), { width: lebarKolom[6] - 8 }),
      34,
    ];
    const tinggiBaris = Math.max(...tinggiIsi) + 9;

    if (y + tinggiBaris > BATAS_BAWAH) {
      doc.addPage();
      y = MARGIN.top;
      y = gambarHeaderTabel(doc, y);
    }

    const yTeks = y + 4;

    // Kolom nomor
    doc.font("Helvetica").fontSize(8).fillColor(TINTA_3);
    doc.text(String(indeks + 1), xKolom[0] + 4, yTeks, { width: lebarKolom[0] - 8, lineBreak: false });

    // Kolom tanggal: rel tanggal ala buku agenda (hari besar, bulan-tahun, jam)
    doc.font("Helvetica-Bold").fontSize(12).fillColor(TINTA);
    doc.text(hari, xKolom[1] + 4, y - 1, { width: lebarKolom[1] - 8, lineBreak: false });
    doc.font("Helvetica").fontSize(7).fillColor(TINTA_3);
    doc.text(bulan, xKolom[1] + 4, y + 15, { width: lebarKolom[1] - 8, lineBreak: false });
    doc.font("Helvetica").fontSize(7.5).fillColor(TINTA_2);
    doc.text(jam, xKolom[1] + 4, y + 25, { width: lebarKolom[1] - 8, lineBreak: false });

    const isiSel = [a.keteranganAcara, a.tempat, teksPimpinan(a), a.penanggungJawab, teksLampiran(a)];
    isiSel.forEach((teks, i) => {
      const kolom = i + 2;
      doc
        .font(i === 0 ? "Helvetica-Bold" : "Helvetica")
        .fontSize(8)
        .fillColor(i === 0 ? TINTA : TINTA_2)
        .text(teks, xKolom[kolom] + 4, yTeks, { width: lebarKolom[kolom] - 8, lineGap: 1 });
    });

    // Garis rel tanggal (pemisah kolom tanggal dan keterangan)
    const xRel = xKolom[1] + lebarKolom[1];
    doc.strokeColor(GARIS).lineWidth(0.5).moveTo(xRel, y).lineTo(xRel, y + tinggiBaris).stroke();
    doc.moveTo(MARGIN.left, y + tinggiBaris).lineTo(MARGIN.left + LEBAR, y + tinggiBaris).stroke();
    y += tinggiBaris;
  });

  if (data.items.some((a) => a.lampiran.length > 0)) {
    if (y + 26 > BATAS_BAWAH) {
      doc.addPage();
      y = MARGIN.top;
    }
    doc
      .font("Helvetica")
      .fontSize(7.5)
      .fillColor(TINTA_3)
      .text(
        "Nama berkas lampiran tercantum di kolom Lampiran. Rincian tipe dan ukuran berkas ada di Lembar Agenda tiap agenda.",
        MARGIN.left,
        y + 8,
        { width: LEBAR, lineGap: 1 },
      );
  }

  tulisKakiHalaman(doc, "Sekpim · Buku Agenda Pimpinan");
  doc.end();
  return selesai;
}

/** Lembar Agenda: detail satu agenda dengan rel tanggal di kiri data. */
export async function buatPdfAgendaDetail(data: DataAgendaDetail): Promise<Buffer> {
  const a = data.agenda;
  const { doc, selesai } = buatDokumen(
    "Lembar Agenda Pimpinan",
    a.keteranganAcara,
    data.kop?.instansi ?? "Sekpim",
  );

  let y = await tulisKop(doc, data.kop, MARGIN.top);
  doc.font("Helvetica-Bold").fontSize(12.5).fillColor(TINTA);
  doc.text("LEMBAR AGENDA PIMPINAN", MARGIN.left, y, { width: LEBAR, align: "center" });
  y = doc.y + 3;
  tulisCatatanCetak(doc, data);
  y = doc.y + 18;

  const d = new Date(a.tanggalJam);
  const yRel = y;
  const lebarRel = 84;
  const xLabel = MARGIN.left + lebarRel + 16;
  const lebarField = MARGIN.left + LEBAR - xLabel;
  const lebarLabel = 84;

  // Rel tanggal: hari besar, bulan-tahun, jam
  doc.font("Helvetica-Bold").fontSize(30).fillColor(TINTA);
  doc.text(String(d.getDate()), MARGIN.left, yRel - 4, { width: lebarRel - 8, lineBreak: false });
  doc.font("Helvetica").fontSize(9.5).fillColor(TINTA_2);
  doc.text(`${namaBulan(d.getMonth())} ${d.getFullYear()}`, MARGIN.left, yRel + 34, {
    width: lebarRel - 6,
    lineBreak: false,
  });
  doc.font("Helvetica").fontSize(9).fillColor(TINTA_3);
  doc.text(`Pukul ${formatJam(d)}`, MARGIN.left, yRel + 48, { width: lebarRel - 6, lineBreak: false });

  const fields: Array<[string, string]> = [
    ["Tempat", a.tempat],
    ["Pimpinan", a.pimpinan?.trim() || "Belum diisi"],
    ["Penanggung jawab", a.penanggungJawab],
    ["Keterangan acara", a.keteranganAcara],
  ];
  let yKanan = yRel;
  for (const [label, nilai] of fields) {
    doc.font("Helvetica-Bold").fontSize(8.5).fillColor(TINTA_3);
    doc.text(label, xLabel, yKanan + 1, { width: lebarLabel - 6, lineGap: 1 });
    doc.font("Helvetica").fontSize(10).fillColor(TINTA);
    doc.text(nilai, xLabel + lebarLabel, yKanan, { width: lebarField - lebarLabel, lineGap: 2 });
    yKanan = Math.max(doc.y, yKanan + 14) + 8;
  }

  const yRelBawah = Math.max(yKanan, yRel + 64);
  doc.strokeColor(GARIS).lineWidth(0.6).moveTo(MARGIN.left + lebarRel, yRel - 2).lineTo(MARGIN.left + lebarRel, yRelBawah).stroke();

  y = Math.max(yRelBawah, yKanan) + 10;
  doc.strokeColor(GARIS).lineWidth(0.7).moveTo(MARGIN.left, y).lineTo(MARGIN.left + LEBAR, y).stroke();
  y += 14;

  doc.font("Helvetica-Bold").fontSize(10).fillColor(TINTA);
  doc.text("Lampiran dokumen", MARGIN.left, y, { lineBreak: false });
  doc.font("Helvetica").fontSize(8.5).fillColor(TINTA_3);
  doc.text(`${a.lampiran.length} berkas`, MARGIN.left + LEBAR - 80, y + 1, {
    width: 80,
    align: "right",
    lineBreak: false,
  });
  y += 18;

  if (a.lampiran.length === 0) {
    doc.font("Helvetica").fontSize(9).fillColor(TINTA_3);
    doc.text("Belum ada lampiran.", MARGIN.left, y);
    y = doc.y;
  } else {
    a.lampiran.forEach((l, indeks) => {
      if (y + 30 > BATAS_BAWAH) {
        doc.addPage();
        y = MARGIN.top;
      }
      doc.font("Helvetica-Bold").fontSize(9).fillColor(TINTA);
      doc.text(`${indeks + 1}. ${labelKategori(l.kategori)}`, MARGIN.left, y, {
        width: 120,
        lineBreak: false,
      });
      doc.font("Helvetica").fontSize(9).fillColor(TINTA_2);
      doc.text(l.namaAsli, MARGIN.left + 124, y, { width: LEBAR - 124, lineGap: 1 });
      y = doc.y + 1;
      doc.font("Helvetica").fontSize(7.5).fillColor(TINTA_3);
      doc.text(`${l.tipe} · ${formatUkuran(l.ukuran)}`, MARGIN.left + 124, y, { width: LEBAR - 124 });
      y = doc.y + 8;
    });
  }

  tulisKakiHalaman(doc, "Sekpim · Lembar Agenda Pimpinan");
  doc.end();
  return selesai;
}
