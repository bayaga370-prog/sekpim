import type { LucideIcon } from "lucide-react";

export function Empty({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="empty">
      <Icon size={22} strokeWidth={1.5} aria-hidden />
      <strong>{title}</strong>
      {children}
    </div>
  );
}
