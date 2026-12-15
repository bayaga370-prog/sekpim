import type { Metadata } from "next";
import { wajibMasuk } from "@/lib/auth";
import { ambilPengaturan } from "@/lib/pengaturan";
import { Sidebar } from "@/components/Sidebar";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {};

export default async function LayoutAplikasi({ children }: { children: React.ReactNode }) {
  const [pengguna, situs] = await Promise.all([wajibMasuk(), ambilPengaturan()]);

  return (
    <div className="shell">
      <Sidebar
        namaSitus={situs.namaSitus}
        alamat={situs.alamat}
        telepon={situs.telepon}
        logoPath={situs.logoPath}
        pengguna={pengguna.nama}
        peran={pengguna.peran}
      />
      <div className="main">{children}</div>
    </div>
  );
}
