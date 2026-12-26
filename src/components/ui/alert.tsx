import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

type AlertProps = HTMLAttributes<HTMLDivElement> & { variant?: "info" | "success" | "warning" | "danger" };

export function Alert({ className, variant = "info", ...props }: AlertProps) {
  return <div className={cn("ui-alert", `ui-alert-${variant}`, className)} role={variant === "danger" ? "alert" : "status"} {...props} />;
}
