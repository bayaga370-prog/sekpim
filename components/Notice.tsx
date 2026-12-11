import { AlertTriangle, CheckCircle2, Info } from "lucide-react";

const ikon = {
  info: Info,
  ok: CheckCircle2,
  warn: AlertTriangle,
  seal: AlertTriangle,
} as const;

export function Notice({
  tone = "info",
  children,
}: {
  tone?: keyof typeof ikon;
  children: React.ReactNode;
}) {
  const Icon = ikon[tone];
  return (
    <div className="notice" data-tone={tone} role={tone === "warn" || tone === "seal" ? "alert" : undefined}>
      <Icon size={16} strokeWidth={1.5} aria-hidden />
      <div>{children}</div>
    </div>
  );
}
