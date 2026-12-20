import { TransitLine } from "@/components/brand/transit-line";

/** Faixa preta no topo de cada página (título + subtítulo), com o remate amarelo da TML. */
export function PageHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="px-4 pt-4 md:px-6">
      <div
        className="flex items-center gap-4 overflow-hidden rounded-lg border-l-4 border-brand px-4 py-2.5 text-white shadow-sm"
        style={{ background: "var(--page-header-gradient)" }}
      >
        <div className="min-w-0 flex-1">
          <h1 className="font-heading text-base leading-tight font-semibold">{title}</h1>
          {subtitle && <p className="text-xs text-white/75">{subtitle}</p>}
        </div>
        <TransitLine onDark className="hidden w-28 shrink-0 sm:flex" />
      </div>
    </div>
  );
}

/** Contentor padrão do conteúdo das páginas. */
export function PageBody({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-1 flex-col gap-4 p-4 md:px-6">{children}</div>;
}
