import { Ban, Check, CircleAlert, CircleX } from "lucide-react";

const statusStyles = {
  success: { className: "status-active", Icon: Check },
  warning: { className: "status-low", Icon: CircleAlert },
  danger: { className: "status-danger", Icon: CircleX },
  inactive: { className: "status-inactive", Icon: Ban },
} as const;

export function StatusBadge({ status, children }: { status: keyof typeof statusStyles; children: React.ReactNode }) {
  const { className, Icon } = statusStyles[status];
  return <span className={`status-chip ${className}`}><Icon size={14} aria-hidden="true" />{children}</span>;
}
