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

  // Pastikan baris tujuan surat terpisah rapi
  isi = isi
    .replace(/^(Kepada Yth\.)\s+(?!\n)/im, "$1\n")
    .replace(/\s+(di Tempat|di\s+[A-Z][a-zA-Z\s]+)$/gm, "\n$1");

  // Pastikan rincian kegiatan (Hari/Tanggal, Waktu, Tempat, Acara, dll.) turun ke baris baru
  isi = isi.replace(
    /\s+(Hari\s*\/?\s*Tanggal|Hari|Tanggal|Waktu|Pukul|Tempat|Lokasi|Acara|Kegiatan|Agenda)\s*:/gi,
    "\n$1:"
  );

  // Pastikan item numbering / bullet yang menempel dalam satu baris terpisah ke baris baru
  isi = isi.replace(/([.:;])\s+((?:\d+|[a-zA-Z])[.)]|[•\-–])\s+/g, "$1\n$2 ");

  return isi;
}
