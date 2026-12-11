import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import { ambilPengaturan } from "@/lib/pengaturan";
import "./globals.css";

const sans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-sans",
  display: "swap",
});

const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono",
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const situs = await ambilPengaturan();
  const ikon = situs.faviconPath ? `/api/berkas/${situs.faviconPath}` : "/favicon.ico";
  return {
    title: {
      default: `${situs.namaSitus} - Surat & Arsip`,
      template: `%s - ${situs.namaSitus}`,
    },
    description: situs.deskripsi,
    keywords: situs.kataKunci ? situs.kataKunci.split(",").map((k) => k.trim()).filter(Boolean) : undefined,
    applicationName: situs.namaSitus,
    icons: { icon: ikon },
    openGraph: {
      title: situs.namaSitus,
      description: situs.deskripsi,
      siteName: situs.namaSitus,
      locale: "id_ID",
      type: "website",
    },
    twitter: { card: "summary", title: situs.namaSitus, description: situs.deskripsi },
    robots: { index: false, follow: false },
  };
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={`${sans.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
