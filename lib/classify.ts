import { namaBulan } from "@/lib/format";

export type Arah = "SURAT_MASUK" | "SURAT_KELUAR";

export type JenisTerdeteksi = {
  nama: string;
  kode: string;
  baru: boolean;
};

export type HasilKlasifikasi = {
  arah: Arah;
  jenis: JenisTerdeteksi;
  nomor: string;
  tanggal: Date;
  perihal: string;
  pengirim: string;
  tujuan: string;
  ringkasan: string;
  confidence: number;
  catatan: string[];
};

type AturanJenis = {
  nama: string;
  kode: string;
  kata: string[];
};

export const ATURAN_JENIS: AturanJenis[] = [
  {
    nama: "Pemberitahuan",
    kode: "PB",
    kata: ["pemberitahuan", "diberitahukan", "menginformasikan", "maklumat", "pengumuman"],
  },
  {
    nama: "Permohonan Bantuan",
    kode: "PBT",
    kata: ["permohonan bantuan", "mohon bantuan", "dana", "sponsor", "donasi", "bantuan"],
  },
  {
    nama: "Izin Gedung",
    kode: "IZ",
    kata: ["izin gedung", "penggunaan gedung", "aula", "lapangan", "tempat kegiatan", "izin tempat"],
  },
  {
    nama: "Undangan",
    kode: "UD",
    kata: ["undangan", "mengundang", "menghadiri", "rapat", "dimohon hadir"],
  },
  {
    nama: "Surat Tugas",
    kode: "ST",
    kata: ["surat tugas", "ditugaskan", "menugaskan", "tugas dinas"],
  },
];

const ROMAN_BULAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];

function normal(teks: string): string {
  return teks.replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n');
}

function barisBersih(teks: string): string[] {
  return teks
    .split("\n")
    .map((b) => b.trim())
    .filter(Boolean);
}

function ambilNomor(teks: string): string {
  const cocok = /(?:nomor|no\.?)\s*[:.]?\s*([0-9][0-9A-Za-z./\-]{2,40})/i.exec(teks);
  return cocok ? cocok[1].replace(/[.,;]+$/, "") : "";
}

/** OCR sering salah membaca angka Romawi dan angka nol. Perbaiki bagian nomor saja. */
function perbaikiNomorOcr(nomor: string, aktif: boolean): string {
  if (!aktif || !nomor) return nomor;
  const ROMAN_SALAH: Array<[RegExp, string]> = [
    [/^X11$/i, "XII"],
    [/^X1$/i, "XI"],
    [/^1X$/i, "IX"],
    [/^V111$/i, "VIII"],
    [/^V11$/i, "VII"],
    [/^V1$/i, "VI"],
    [/^1V$/i, "IV"],
    [/^111$/i, "III"],
    [/^11$/i, "II"],
  ];
  return nomor
    .split("/")
    .map((bagian) => {
      if (/^[0-9O]+$/i.test(bagian)) return bagian.replace(/[Oo]/g, "0");
      for (const [pola, benar] of ROMAN_SALAH) if (pola.test(bagian)) return benar;
      return bagian;
    })
    .join("/");
}

function ambilPerihal(teks: string): string {
  const cocok = /(?:perihal|hal)\s*[:.]\s*([^\n]{3,160})/i.exec(teks);
  return cocok ? cocok[1].replace(/\s+/g, " ").trim() : "";
}

function ambilTanggal(teks: string) {
  const berpola = /(?:tanggal|tgl\.?)\s*[:.]?\s*(\d{1,2}\s+[A-Za-z]+\.?\s+\d{4}|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})/i.exec(
    teks,
  );
  const sumber = berpola
    ? berpola[1]
    : (/\b(\d{1,2}\s+(?:Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember)\s+\d{4})\b/i.exec(
        teks,
      )?.[1] ?? "");
  if (!sumber) return { tanggal: new Date(), ketemu: false };

  const namaBulan = sumber.replace(/\s+/g, " ").trim().split(" ");
  if (namaBulan.length === 3) {
    const index = ["januari", "februari", "maret", "april", "mei", "juni", "juli", "agustus", "september", "oktober", "november", "desember"].indexOf(
      namaBulan[1].toLowerCase().replace(/\.$/, ""),
    );
    if (index >= 0) {
      return { tanggal: new Date(Number(namaBulan[2]), index, Number(namaBulan[0])), ketemu: true };
    }
  }
  const numerik = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec(sumber);
  if (numerik) {
    const tahun = Number(numerik[3].length === 2 ? `20${numerik[3]}` : numerik[3]);
    return { tanggal: new Date(tahun, Number(numerik[2]) - 1, Number(numerik[1])), ketemu: true };
  }
  return { tanggal: new Date(), ketemu: false };
}

/** Baris penerima setelah "Yth." sampai baris yang berakhir "di". */
function ambilPenerima(teks: string): string {
  const cocok = /(?:kepada\s+)?yth\.?\s*([^\n]{2,120})(?:\n([^\n]{0,120}))?/i.exec(teks);
  if (!cocok) return "";
  const bagian = [cocok[1], cocok[2] ?? ""]
    .map((b) => b.replace(/^[-–—\s]+/, "").trim())
    .filter((b) => b && !/^di\s+tempat$/i.test(b) && !/^di\s+[a-z]+$/i.test(b));
  return bagian.join(", ").slice(0, 140);
}

/** Pengirim dari kop surat: baris awal yang menyebut lembaga. */
function ambilPengirim(teks: string, instansiKunci: string[]): string {
  const baris = barisBersih(teks).slice(0, 10);
  const pola = /(yayasan|sekolah|madrasah|dinas|kementerian|universitas|institut|politeknik|panitia|komite|badan|lembaga|pt|cv|smp|sma|smk|sd)\b/i;
  for (const b of baris) {
    if (pola.test(b) && b.length < 120 && !/nomor|perihal|hal\s*:/i.test(b)) return b;
  }
  return instansiKunci[0] ?? "";
}

function pilihJenis(teks: string, perihal: string): { jenis: JenisTerdeteksi; skor: number } {
  const gabungan = `${perihal}\n${teks}`.toLowerCase();
  let terbaik: AturanJenis | null = null;
  let skorTerbaik = 0;

  for (const aturan of ATURAN_JENIS) {
    let skor = 0;
    for (const kata of aturan.kata) {
      if (perihal.toLowerCase().includes(kata)) skor += 3;
      const jumlah = gabungan.split(kata).length - 1;
      skor += Math.min(jumlah, 3);
    }
    if (skor > skorTerbaik) {
      skorTerbaik = skor;
      terbaik = aturan;
    }
  }

  if (terbaik && skorTerbaik >= 2) {
    return { jenis: { ...terbaik, baru: false }, skor: skorTerbaik };
  }

  const dasar = perihal || "Surat Umum";
  const nama = dasar
    .split(/\s+/)
    .slice(0, 4)
    .map((k) => k.charAt(0).toUpperCase() + k.slice(1).toLowerCase())
    .join(" ")
    .replace(/[^A-Za-z0-9\s]/g, "")
    .trim();
  const inisial = nama
    .split(/\s+/)
    .map((k) => k.charAt(0).toUpperCase())
    .join("")
    .slice(0, 3);
  return {
    jenis: { nama: nama || "Surat Umum", kode: inisial || "SU", baru: true },
    skor: 0,
  };
}

function ringkas(teks: string): string {
  const isi = teks
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter(
      (p) =>
        p.length > 60 &&
        !/^(nomor|perihal|hal|lampiran|tanggal|kepada|yth|dengan hormat)/i.test(p) &&
        !/hormat kami|ttd|tanda tangan/i.test(p),
    );
  return (isi[0] ?? "").slice(0, 240);
}

export function kodeDariNama(nama: string): string {
  return (
    nama
      .split(/\s+/)
      .map((k) => k.charAt(0).toUpperCase())
      .join("")
      .replace(/[^A-Z]/g, "")
      .slice(0, 3) || "SU"
  );
}

export function nomorLengkap(urut: number, kodeJenis: string, kodeInstansi: string, bulan: number, tahun: number): string {
  return `${String(urut).padStart(3, "0")}/${kodeJenis}-${kodeInstansi}/${ROMAN_BULAN[bulan]}/${tahun}`;
}

export function klasifikasi(
  teksMentah: string,
  opsi: { namaFile?: string; instansiKunci?: string[]; teksOcr?: boolean } = {},
): HasilKlasifikasi {
  const teks = normal(teksMentah);
  const namaFile = (opsi.namaFile ?? "").toLowerCase();
  const kunci = (opsi.instansiKunci ?? []).map((k) => k.toLowerCase()).filter(Boolean);
  const catatan: string[] = [];
  let confidence = 0.4;

  const nomor = perbaikiNomorOcr(ambilNomor(teks), Boolean(opsi.teksOcr));
  const perihal = ambilPerihal(teks);
  const { tanggal, ketemu: tanggalKetemu } = ambilTanggal(teks);
  const penerima = ambilPenerima(teks);
  const pengirim = ambilPengirim(teks, kunci);

  if (nomor) confidence += 0.15;
  else catatan.push("Nomor surat tidak terbaca");
  if (perihal) confidence += 0.1;
  else catatan.push("Perihal tidak terbaca");
  if (tanggalKetemu) confidence += 0.1;
  else catatan.push("Tanggal surat tidak terbaca");

  // Arah: petunjuk nama file, lalu apakah kop memuat nama instansi sendiri.
  let arah: Arah = "SURAT_MASUK";
  if (/masuk|incoming|diterima/.test(namaFile)) {
    arah = "SURAT_MASUK";
    confidence += 0.2;
    catatan.push("Arah dari nama file");
  } else if (/keluar|outgoing|dikirim/.test(namaFile)) {
    arah = "SURAT_KELUAR";
    confidence += 0.2;
    catatan.push("Arah dari nama file");
  } else {
    const kepala = teks.slice(0, 600).toLowerCase();
    const kopSendiri = kunci.some((k) => k.length > 3 && kepala.includes(k));
    const isi = teks.toLowerCase();
    const petunjukMasuk = ["mengajukan permohonan", "memohon", "kami mohon", "mohon kiranya"].filter((k) =>
      isi.includes(k),
    ).length;
    const petunjukKeluar = ["bersama ini kami", "kami mengundang", "diberitahukan", "kami sampaikan", "atas perhatian"].filter(
      (k) => isi.includes(k),
    ).length;

    if (kopSendiri) {
      arah = "SURAT_KELUAR";
      confidence += 0.15;
    } else if (petunjukMasuk > petunjukKeluar) {
      arah = "SURAT_MASUK";
      confidence += 0.1;
    } else if (petunjukKeluar > petunjukMasuk) {
      arah = "SURAT_KELUAR";
      confidence += 0.1;
    } else {
      catatan.push("Arah surat ditebak, perlu dicek");
    }
  }

  const { jenis, skor } = pilihJenis(teks, perihal);
  if (skor >= 2) confidence += 0.15;
  if (jenis.baru) catatan.push("Jenis surat baru dibuat dari perihal");
  if (opsi.teksOcr) {
    confidence -= 0.1;
    catatan.push("Teks hasil OCR, cek ulang");
  }
  if (!teks.trim()) {
    confidence = 0.1;
    catatan.push("Tidak ada teks terbaca, isi manual");
  }

  return {
    arah,
    jenis,
    nomor,
    tanggal,
    perihal: perihal || "Tanpa perihal",
    pengirim: arah === "SURAT_MASUK" ? pengirim || "Belum diketahui" : pengirim,
    tujuan: arah === "SURAT_KELUAR" ? penerima || "Belum diketahui" : penerima,
    ringkasan: ringkas(teks) || `${perihal || "Surat"} diterima ${namaBulan(tanggal.getMonth())} ${tanggal.getFullYear()}`,
    confidence: Math.max(0.1, Math.min(0.98, Number(confidence.toFixed(2)))),
    catatan,
  };
}
