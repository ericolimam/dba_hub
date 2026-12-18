/** Faixa em gradiente no topo de cada página (título + subtítulo), como na referência. */
export function PageHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="px-4 pt-4 md:px-6">
      <div
        className="rounded-lg border-l-4 border-brand px-4 py-2.5 text-white shadow-sm"
        style={{ background: "var(--page-header-gradient)" }}
      >
        <h1 className="text-base leading-tight font-semibold">{title}</h1>
        {subtitle && <p className="text-xs text-white/85">{subtitle}</p>}
      </div>
    </div>
  );
}

/** Contentor padrão do conteúdo das páginas. */
export function PageBody({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-1 flex-col gap-4 p-4 md:px-6">{children}</div>;
}
