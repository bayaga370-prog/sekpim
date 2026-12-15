export type Variabel = {
  key: string;
  label: string;
  multiline: boolean;
  date: boolean;
};

const LABEL_KHUSUS: Record<string, string> = {
  tujuan: "Tujuan surat",
  perihal: "Perihal",
  nama_pemohon: "Nama pemohon",
  referensi: "Referensi surat masuk",
  rincian: "Rincian kebutuhan",
  lokasi: "Lokasi kegiatan",
  tanggal_kegiatan: "Tanggal kegiatan",
  waktu: "Waktu",
  nama_kegiatan: "Nama kegiatan",
  nama_instansi: "Nama instansi",
  penandatangan: "Penandatangan",
  salam: "Salam penutup",
};

function labelDari(key: string): string {
  if (LABEL_KHUSUS[key]) return LABEL_KHUSUS[key];
  const kata = key.replace(/_/g, " ");
  return kata.charAt(0).toUpperCase() + kata.slice(1);
}

export function ekstrakVariabel(teks: string): Variabel[] {
  const hasil: Variabel[] = [];
  const terlihat = new Set<string>();
  const pola = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;
  let cocok: RegExpExecArray | null;
  while ((cocok = pola.exec(teks))) {
    const key = cocok[1];
    if (terlihat.has(key)) continue;
    terlihat.add(key);
    hasil.push({
      key,
      label: labelDari(key),
      multiline: ["rincian", "isi", "kebutuhan", "catatan", "referensi"].some((k) => key.includes(k)),
      date: key.startsWith("tanggal"),
    });
  }
  return hasil;
}

export function isiVariabel(template: string, nilai: Record<string, string>): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_utuh, key: string) => {
    const isi = (nilai[key] ?? "").trim();
    return isi || `[${key.replace(/_/g, " ")}]`;
  });
}

/** Balikkan nilai final ke placeholder agar acuan berikutnya tetap punya variabel. */
export function detokenisasi(teks: string, nilai: Record<string, string>): string {
  let hasil = teks.replace(/\r\n?/g, "\n");
  const urut = Object.entries(nilai)
    .filter(([, isi]) => isi.trim().length > 2)
    .sort((a, b) => b[1].length - a[1].length);
  for (const [key, isi] of urut) {
    hasil = hasil.split(isi.trim()).join(`{{${key}}}`);
  }
  return hasil;
}

/** Teks paragraf (dipisah baris kosong) menjadi HTML sederhana. */
export function teksKeHtml(teks: string): string {
  const paragraf = teks
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  return paragraf.map((p) => `<p>${escapeHtml(p).replace(/\n/g, "<br />")}</p>`).join("\n");
}

export function htmlKeTeks(html: string): string {
  return html
    .replace(/<\/(p|div|li|h[1-6])>/gi, "\n\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function escapeHtml(teks: string): string {
  return teks
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function paragrafDari(teks: string): string[] {
  const hasil = teks
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  while (hasil.length > 0 && /^hormat kami[,.]?$/i.test(hasil[hasil.length - 1])) hasil.pop();
  return hasil;
}

/** Ambil hanya badan surat dari teks PDF lengkap, dengan memotong Kop/Metadata di atas dan Blok TTD di bawah. */
export function ambilBadanSurat(teksLengkap: string): string {
  const baris = teksLengkap.replace(/\r\n?/g, "\n").split("\n");
  let mulai = 0;

  for (let i = 0; i < baris.length; i++) {
    const b = baris[i].trim();
    if (/^(perihal|hal)\s*:/i.test(b)) {
      mulai = i + 1;
      break;
    }
    if (/^(kepada\s+yth|yth\.|dengan\s+hormat|assalamu)/i.test(b)) {
      mulai = i;
      break;
    }
  }

  let akhir = baris.length;
  for (let i = mulai; i < baris.length; i++) {
    const b = baris[i].trim();
    if (/^(hormat\s+kami|wassalamu|mengetahui)[,.]?$/i.test(b)) {
      akhir = i;
      break;
    }
    if (/^(ambokembang|pekalongan|kedungwuni),\s*\d{1,2}\s+[a-z]+\s+\d{4}$/i.test(b) && i > mulai + 2) {
      akhir = i;
      break;
    }
  }

  let isi = baris
    .slice(mulai, akhir)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  // 1. Pisahkan Kepada Yth., nama tujuan, dan "di Tempat" ke baris masing-masing
  isi = isi
    .replace(/^(Kepada Yth\.)\s*(?!\n)/im, "$1\n")
    .replace(/\s+(di Tempat|di\s+[A-Z][a-zA-Z\s]+)$/gm, "\n$1");

  // 2. Pisahkan label rincian kegiatan (Hari/Tanggal, Waktu, Tempat, Acara, dll.) ke baris baru
  isi = isi.replace(
    /([^\n])\s*(Hari\s*\/?\s*Tanggal|Hari|Tanggal|Waktu|Pukul|Tempat|Lokasi|Acara|Kegiatan|Agenda)\s*:/gi,
    "$1\n$2:"
  );

  // 3. Pisahkan item numbering / bullet / sub-poin yang menempel dalam satu baris ke baris baru
  isi = isi.replace(/([.:;])\s*((?:\d+|[a-zA-Z])[.)]|[•\-–])\s+/g, "$1\n$2 ");

  return isi;
}

