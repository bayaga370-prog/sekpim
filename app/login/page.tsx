import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LockKeyhole, ShieldCheck } from "lucide-react";
import { masuk } from "@/lib/actions";
import { ambilPengaturan } from "@/lib/pengaturan";
import { penggunaSekarang } from "@/lib/auth";
import { tujuanRedirectAman } from "@/lib/security";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Masuk",
  robots: { index: false, follow: false },
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ galat?: string; lanjut?: string }>;
}) {
  const [params, situs, pengguna] = await Promise.all([searchParams, ambilPengaturan(), penggunaSekarang()]);
  if (pengguna) redirect("/");
  const lanjut = tujuanRedirectAman(params.lanjut ?? "/");

  return (
    <main className="auth">
      <section className="auth-intro">
        <div className="auth-brand">
          {situs.logoPath ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="brand-logo" src={`/api/berkas/${situs.logoPath}`} alt={situs.namaSitus} />
          ) : (
            <span className="brand-mark" aria-hidden>
              {situs.namaSitus.charAt(0).toUpperCase()}
            </span>
          )}
          <span className="auth-brand-name">{situs.namaSitus}</span>
        </div>

        <div className="auth-copy">
          <p className="eyebrow">Sekretariat pimpinan</p>
          <h1 className="auth-title">
            Surat keluar dan arsip masuk,
            <br />
            dalam satu register.
          </h1>
          <p className="auth-lead">
            Nomor urut dijaga row lock basis data, kop dan tanda tangan dipasang otomatis, dan setiap surat
            lama dibaca sebagai acuan berikutnya.
          </p>
        </div>

        <ul className="auth-points">
          <li>
            <ShieldCheck size={15} strokeWidth={1.5} aria-hidden />
            Sesi masuk dicatat dan dibatasi percobaannya.
          </li>
          <li>
            <LockKeyhole size={15} strokeWidth={1.5} aria-hidden />
            Kata sandi disimpan sebagai hash scrypt, bukan teks biasa.
          </li>
        </ul>

        <p className="auth-foot">
          {situs.alamat ?? "Alamat instansi belum diatur"}
          {situs.telepon ? ` · ${situs.telepon}` : ""}
        </p>
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <h2 className="auth-card-title">Masuk ke ruang kerja</h2>

          {params.galat ? <div className="notice" data-tone="seal">{params.galat.slice(0, 300)}</div> : null}

          <form action={masuk} className="stack-sm">
            <input type="hidden" name="lanjut" value={lanjut} />
            <div className="field">
              <label className="label" htmlFor="username">
                Nama pengguna
              </label>
              <input
                className="input"
                id="username"
                name="username"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                required
                maxLength={60}
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="password">
                Kata sandi
              </label>
              <input
                className="input"
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                maxLength={200}
              />
            </div>
            <button className="btn btn-primary auth-submit" type="submit">
              Masuk
            </button>
          </form>
        </div>
      </section>
    </main>
  );
}
