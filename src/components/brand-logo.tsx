import { DatabaseIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** Marca DBA Hub: quadrado amarelo TML com a base de dados a preto e o nome com "Hub" em destaque. */
export function BrandLogo({ className, showName = true }: { className?: string; showName?: boolean }) {
  return (
    <span className={cn("flex items-center gap-2 font-semibold", className)}>
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand text-brand-foreground shadow-sm">
        <DatabaseIcon className="size-4.5" strokeWidth={2.4} />
      </span>
      {showName && (
        <span className="flex items-center gap-1 truncate font-heading text-base tracking-tight">
          DBA
          <span className="rounded-full bg-brand px-1.5 leading-snug text-brand-foreground">Hub</span>
        </span>
      )}
    </span>
  );
}
