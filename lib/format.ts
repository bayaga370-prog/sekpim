const BULAN = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];

export function namaBulan(bulan: number): string {
  return BULAN[bulan] ?? "Januari";
}

export function romawi(bulan: number): string {
  return ROMAN[bulan] ?? "I";
}

/** "11 Desember 2026" */
export function formatTanggal(tanggal: Date | string): string {
  const d = typeof tanggal === "string" ? new Date(tanggal) : tanggal;
  return `${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`;
}

/** "11 Des 2026" */
export function formatTanggalPendek(tanggal: Date | string): string {
  const d = typeof tanggal === "string" ? new Date(tanggal) : tanggal;
  return `${String(d.getDate()).padStart(2, "0")} ${BULAN[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`;
}

/** "08:05" dalam zona waktu lokal. */
export function formatJam(tanggal: Date | string): string {
  const d = typeof tanggal === "string" ? new Date(tanggal) : tanggal;
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** ISO date lokal untuk input type="date" (tanpa geser UTC). */
export function toDateInput(tanggal: Date | string): string {
  const d = typeof tanggal === "string" ? new Date(tanggal) : tanggal;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Tanggal lokal hari ini dalam format "YYYY-MM-DD". */
export function hariIniInput(): string {
  return toDateInput(new Date());
}

/** Menerima "2026-12-11" atau "11 Desember 2026" atau "11/12/2026". */
export function parseTanggal(teks: string): Date | null {
  const trimmed = teks.trim();
  if (!trimmed) return null;

  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (iso) return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));

  const numerik = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec(trimmed);
  if (numerik) {
    const tahun = Number(numerik[3].length === 2 ? `20${numerik[3]}` : numerik[3]);
    return new Date(tahun, Number(numerik[2]) - 1, Number(numerik[1]));
  }

  const cocok = /(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/.exec(trimmed);
  if (cocok) {
    const index = BULAN.findIndex(
      (b) => b.toLowerCase() === cocok[2].toLowerCase() || b.slice(0, 3).toLowerCase() === cocok[2].toLowerCase(),
    );
    if (index >= 0) return new Date(Number(cocok[3]), index, Number(cocok[1]));
  }

  const fallback = new Date(trimmed);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

/** "PB-01" -> "PB" */
export function kodeInstansiDari(kode: string): string {
  return kode.toUpperCase().replace(/[^A-Z0-9-]/g, "");
}
