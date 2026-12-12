"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RotateCcw, Loader2, CheckCircle2, AlertTriangle } from "lucide-react";
import { reEkstrakSemuaArsip } from "@/lib/actions";

type Hasil = {
  berhasil: number;
  keluarBerhasil: number;
  keluarGagal: number;
  masukBerhasil: number;
  masukGagal: number;
  gagal: number;
  total: number;
};

export function ReEkstrakButton({ disabled, jumlahKeluar, jumlahMasuk }: {
  disabled?: boolean;
  jumlahKeluar: number;
  jumlahMasuk: number;
}) {
  const [loading, setLoading] = useState(false);
  const [hasil, setHasil] = useState<Hasil | null>(null);
  const router = useRouter();

  async function klik() {
    if (loading) return;
    setLoading(true);
    setHasil(null);
    try {
      const r = await reEkstrakSemuaArsip();
      // Map the action result to the Hasil type with safe defaults
      const mapped: Hasil = {
        berhasil: r?.berhasil ?? 0,
        keluarBerhasil: r?.keluarBerhasil ?? 0,
        keluarGagal: r?.keluarGagal ?? 0,
        masukBerhasil: r?.masukBerhasil ?? 0,
        masukGagal: r?.masukGagal ?? 0,
        gagal: r?.gagal ?? 0,
        total: r?.total ?? 0,
      };
      setHasil(mapped);
      router.refresh();
    } catch (e) {
      console.error(e);
      setHasil({
        berhasil: 0,
        keluarBerhasil: 0,
        keluarGagal: 0,
        masukBerhasil: 0,
        masukGagal: 0,
        gagal: 1,
        total: 1,
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <span style={{ position: "relative", display: "inline-flex" }}>
      <button
        type="button"
        className="btn btn-primary"
        onClick={klik}
        disabled={disabled || loading || jumlahKeluar + jumlahMasuk === 0}
        aria-busy={loading}
      >
        {loading ? (
          <Loader2 size={15} strokeWidth={1.5} aria-hidden style={{ animation: "spin 1s linear infinite" }} />
        ) : (
          <RotateCcw size={15} strokeWidth={1.5} aria-hidden />
        )}
        {loading ? `Mengekstrak ulang ${jumlahKeluar + jumlahMasuk} arsip…` : "Re-ekstrak semua PDF lama"}
      </button>
      {hasil && (
        <span
          className="notice"
          data-tone={hasil.gagal > 0 ? "warn" : "ok"}
          role={hasil.gagal > 0 ? "alert" : "status"}
          style={{ position: "absolute", top: "calc(100% + 8px)", right: 0, minWidth: 340, zIndex: 20, boxShadow: "0 8px 24px rgba(0,0,0,.12)" }}
        >
          {hasil.gagal > 0 ? (
            <AlertTriangle size={16} strokeWidth={1.5} aria-hidden />
          ) : (
            <CheckCircle2 size={16} strokeWidth={1.5} aria-hidden />
          )}
          <div>
            <strong>Re-ekstrak selesai.</strong>{" "}
            Keluar: {hasil.keluarBerhasil} berhasil, {hasil.keluarGagal} gagal.{" "}
            Masuk: {hasil.masukBerhasil} berhasil, {hasil.masukGagal} gagal.
          </div>
        </span>
      )}
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </span>
  );
}
