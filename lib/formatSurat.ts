import type { CSSProperties } from "react";

/** Pengaturan lanjutan tampilan badan surat. */
export type FormatSurat = {
  fontFamily: "Arial" | "Times New Roman" | "Helvetica" | "Courier New";
  fontSize: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  lineSpacing: number;
  paragraphSpacing: number;
  numbering: boolean;
  /** Pergeseran tanda tangan (mm) dari posisi bawaan. */
  ttdX: number;
  ttdY: number;
  /** Pergeseran stempel (mm) dari posisi bawaan. */
  stempelX: number;
  stempelY: number;
};

export const FORMAT_DEFAULT: FormatSurat = {
  fontFamily: "Arial",
  fontSize: 11,
  bold: false,
  italic: false,
  underline: false,
  lineSpacing: 1.5,
  paragraphSpacing: 10,
  numbering: false,
  ttdX: 0,
  ttdY: 0,
  stempelX: 0,
  stempelY: 0,
};

const KELUARGA_FONT = ["Arial", "Times New Roman", "Helvetica", "Courier New"] as const;

function angkaDalam(nilai: unknown, bawaan: number, min: number, maks: number): number {
  const n = Number(nilai);
  if (!Number.isFinite(n)) return bawaan;
  return Math.min(maks, Math.max(min, Math.round(n * 10) / 10));
}

function booleanDari(nilai: unknown): boolean {
  return nilai === true || nilai === "true" || nilai === "on" || nilai === 1 || nilai === "1";
}

export function normalFormat(mentah: unknown): FormatSurat {
  const obj = (mentah ?? {}) as Record<string, unknown>;
  const font = KELUARGA_FONT.includes(obj.fontFamily as (typeof KELUARGA_FONT)[number])
    ? (obj.fontFamily as FormatSurat["fontFamily"])
    : FORMAT_DEFAULT.fontFamily;
  return {
    fontFamily: font,
    fontSize: angkaDalam(obj.fontSize, FORMAT_DEFAULT.fontSize, 9, 14),
    bold: booleanDari(obj.bold),
    italic: booleanDari(obj.italic),
    underline: booleanDari(obj.underline),
    lineSpacing: angkaDalam(obj.lineSpacing, FORMAT_DEFAULT.lineSpacing, 1, 2.5),
    paragraphSpacing: angkaDalam(obj.paragraphSpacing, FORMAT_DEFAULT.paragraphSpacing, 0, 24),
    numbering: booleanDari(obj.numbering),
    ttdX: angkaDalam(obj.ttdX, 0, -60, 60),
    ttdY: angkaDalam(obj.ttdY, 0, -60, 60),
    stempelX: angkaDalam(obj.stempelX, 0, -60, 60),
    stempelY: angkaDalam(obj.stempelY, 0, -60, 60),
  };
}

export function bacaFormatJson(json: string | null | undefined): FormatSurat {
  if (!json) return FORMAT_DEFAULT;
  try {
    return normalFormat(JSON.parse(json));
  } catch {
    return FORMAT_DEFAULT;
  }
}

type FontPdf = { normal: string; bold: string; italic: string; boldItalic: string };

const FONT_PDF: Record<FormatSurat["fontFamily"], FontPdf> = {
  Arial: {
    normal: "Helvetica",
    bold: "Helvetica-Bold",
    italic: "Helvetica-Oblique",
    boldItalic: "Helvetica-BoldOblique",
  },
  Helvetica: {
    normal: "Helvetica",
    bold: "Helvetica-Bold",
    italic: "Helvetica-Oblique",
    boldItalic: "Helvetica-BoldOblique",
  },
  "Times New Roman": {
    normal: "Times-Roman",
    bold: "Times-Bold",
    italic: "Times-Italic",
    boldItalic: "Times-BoldItalic",
  },
  "Courier New": {
    normal: "Courier",
    bold: "Courier-Bold",
    italic: "Courier-Oblique",
    boldItalic: "Courier-BoldOblique",
  },
};

export function fontPdf(format: FormatSurat): string {
  const set = FONT_PDF[format.fontFamily] ?? FONT_PDF.Arial;
  if (format.bold && format.italic) return set.boldItalic;
  if (format.bold) return set.bold;
  if (format.italic) return set.italic;
  return set.normal;
}

const FONT_CSS: Record<FormatSurat["fontFamily"], string> = {
  Arial: "Arial, Helvetica, sans-serif",
  Helvetica: "Helvetica, Arial, sans-serif",
  "Times New Roman": "'Times New Roman', Times, serif",
  "Courier New": "'Courier New', Courier, monospace",
};

export function gayaBadan(format: FormatSurat): CSSProperties {
  return {
    fontFamily: FONT_CSS[format.fontFamily] ?? FONT_CSS.Arial,
    fontSize: `${format.fontSize}pt`,
    fontWeight: format.bold ? 700 : 400,
    fontStyle: format.italic ? "italic" : "normal",
    textDecoration: format.underline ? "underline" : "none",
    lineHeight: format.lineSpacing,
    textAlign: "justify",
  };
}

export function gayaParagraf(format: FormatSurat): CSSProperties {
  return {
    margin: `0 0 ${format.paragraphSpacing}pt`,
    whiteSpace: "pre-line",
  };
}

/** Paragraf final, dengan nomor urut bila diminta. */
export function paragrafSiap(paragraf: string[], format: FormatSurat): string[] {
  if (!format.numbering) return paragraf;
  return paragraf.map((isi, i) => `${i + 1}. ${isi}`);
}
