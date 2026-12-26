"use client";

import { LoaderCircle } from "lucide-react";
import { useFormStatus } from "react-dom";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Button } from "@/components/ui/button";

type SubmitButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  children: ReactNode;
  pendingLabel: string;
  variant?: "primary" | "outline" | "ghost" | "danger";
};

export function SubmitButton({ children, pendingLabel, variant = "primary", ...props }: SubmitButtonProps) {
  const { pending } = useFormStatus();
  return <Button {...props} variant={variant} disabled={pending || props.disabled} aria-busy={pending}>
    {pending && <LoaderCircle className="button-spinner" size={16} aria-hidden="true" />}
    {pending ? pendingLabel : children}
  </Button>;
}
