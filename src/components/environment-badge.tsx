import { cn } from "@/lib/utils";

/** Nome do ambiente com a sua cor (ponto + contorno suave), usado nas listas de ambientes e servidores. */
export function EnvironmentBadge({
  environment,
  className,
}: {
  environment: { name: string; color: string };
  className?: string;
}) {
  return (
    <span
      className={cn("inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium", className)}
      style={{ borderColor: `${environment.color}66`, backgroundColor: `${environment.color}14` }}
    >
      <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: environment.color }} aria-hidden />
      {environment.name}
    </span>
  );
}
