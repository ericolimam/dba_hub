import { DatabaseZapIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function BrandLogo({ className, showName = true }: { className?: string; showName?: boolean }) {
  return (
    <span className={cn("flex items-center gap-2 font-semibold", className)}>
      <span
        className="flex size-8 shrink-0 items-center justify-center rounded-lg text-white shadow-sm"
        style={{ background: "linear-gradient(135deg, #0284c7 0%, #1e3a8a 55%, #f97316 100%)" }}
      >
        <DatabaseZapIcon className="size-4.5" />
      </span>
      {showName && (
        <span className="truncate text-base tracking-tight">
          DBA <span className="text-brand">Hub</span>
        </span>
      )}
    </span>
  );
}
