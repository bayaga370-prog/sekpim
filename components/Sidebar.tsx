"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Archive, Calendar, FileStack, LayoutDashboard, LogOut, PenLine, Settings, Stamp, Upload } from "lucide-react";
import { keluar } from "@/lib/actions";
import type { Peran } from "@/lib/security";

const grup = [
  {
    label: "Ruang kerja",
    admin: false,
    item: [
      { href: "/", label: "Ringkasan", icon: LayoutDashboard },
      { href: "/inisiasi", label: "Inisiasi arsip", icon: Upload },
      { href: "/surat/baru", label: "Buat surat", icon: PenLine },
    ],
  },
  {
    label: "Master",
    admin: true,
    item: [
      { href: "/jenis", label: "Jenis surat", icon: FileStack },
      { href: "/kop-ttd", label: "Kop & tanda tangan", icon: Stamp },
    ],
  },
  {
    label: "Arsip",
    admin: false,
    item: [
      { href: "/arsip", label: "Buku agenda", icon: Archive },
      { href: "/agenda", label: "Agenda pimpinan", icon: Calendar },
    ],
  },
  {
    label: "Sistem",
    admin: true,
    item: [{ href: "/pengaturan", label: "Pengaturan umum", icon: Settings }],
  },
];

export function Sidebar({
  namaSitus,
  alamat,
  telepon,
  logoPath,
  pengguna,
  peran,
}: {
  namaSitus: string;
  alamat: string | null;
  telepon: string | null;
  logoPath: string | null;
  pengguna: string;
  peran: Peran;
}) {
  const pathname = usePathname();
  const grupTampil = grup.filter((bagian) => !bagian.admin || peran === "ADMIN");

  return (
    <aside className="sidebar">
      <Link href="/" className="brand" style={{ textDecoration: "none" }}>
        {logoPath ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="brand-logo" src={`/api/berkas/${logoPath}`} alt={namaSitus} />
        ) : (
          <span className="brand-mark" aria-hidden>
            {namaSitus.charAt(0).toUpperCase()}
          </span>
        )}
        <span style={{ minWidth: 0 }}>
          <span className="brand-name">{namaSitus}</span>
          <span className="brand-sub" style={{ display: "block" }}>
            Sekretariat pimpinan
          </span>
        </span>
      </Link>

      {grupTampil.map((bagian) => (
        <div key={bagian.label} style={{ display: "contents" }}>
          <div className="nav-label">{bagian.label}</div>
          <nav className="nav" aria-label={bagian.label}>
            {bagian.item.map(({ href, label, icon: Icon }) => {
              const aktif = href === "/" ? pathname === "/" : pathname.startsWith(href);
              return (
                <Link key={href} href={href} className="nav-link" data-active={aktif}>
                  <Icon size={16} strokeWidth={1.5} aria-hidden />
                  {label}
                </Link>
              );
            })}
          </nav>
        </div>
      ))}

      <div className="sid-foot">
        <strong>{pengguna}</strong>
        {alamat ?? "Alamat instansi belum diatur"}
        {telepon ? (
          <>
            <br />
            {telepon}
          </>
        ) : null}
        <form action={keluar} style={{ marginTop: 10 }}>
          <button className="btn btn-sm btn-ghost" type="submit">
            <LogOut size={14} strokeWidth={1.5} aria-hidden />
            Keluar
          </button>
        </form>
      </div>
    </aside>
  );
}
