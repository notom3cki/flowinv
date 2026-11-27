import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn("flex flex-col gap-1.5 text-sm font-medium text-muted-foreground", className)}>
      {label}
      {children}
    </label>
  );
}

export const fieldClass =
  "h-12 w-full rounded-xl border border-input bg-card px-3 text-base text-foreground shadow-xs outline-hidden transition-colors placeholder:text-muted-foreground/70 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 aria-invalid:border-destructive";

export function TextField({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(fieldClass, className)} {...props} />;
}

export function SelectField({ className, ...props }: ComponentProps<"select">) {
  return <select className={cn(fieldClass, "appearance-auto", className)} {...props} />;
}
