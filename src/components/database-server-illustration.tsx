import { cn } from "@/lib/utils";

/**
 * Servidor de base de dados: bastidor com três discos (LEDs na cor do ambiente) e o cilindro
 * de base de dados no amarelo TML. Decorativo (o nome do servidor está no texto ao lado).
 * Desenho em 64 × 80; a mesma geometria é usada no PDF (export-pdf.ts).
 */
export function DatabaseServerIllustration({ accent, className }: { accent: string; className?: string }) {
  return (
    <svg viewBox="0 0 64 80" aria-hidden className={cn("shrink-0", className)}>
      {/* Sombra */}
      <ellipse cx="30" cy="76.5" rx="24" ry="2.5" fill="currentColor" opacity="0.12" />
      {/* Bastidor */}
      <rect x="6" y="2" width="44" height="72" rx="6" fill="#26272b" stroke="#52525b" strokeWidth="1.5" />
      <rect x="9" y="5" width="38" height="3" rx="1.5" fill="#3f3f46" />
      {[12, 29, 46].map((top) => (
        <g key={top}>
          <rect x="11" y={top} width="34" height="13" rx="2.5" fill="#3a3b41" />
          {[3.5, 6.5, 9.5].map((offset) => (
            <line
              key={offset}
              x1="15"
              x2="29"
              y1={top + offset}
              y2={top + offset}
              stroke="#5b5d65"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
          ))}
          <circle cx="39" cy={top + 6.5} r="2.3" fill={accent} />
          <circle cx="33.5" cy={top + 6.5} r="1.1" fill="#a1a1aa" />
        </g>
      ))}
      <circle cx="28" cy="67" r="2.2" fill="none" stroke="#71717a" strokeWidth="1.2" />
      {/* Cilindro de base de dados */}
      <path d="M39 51 v15 a11 4 0 0 0 22 0 v-15" fill="#ffdd00" stroke="#141414" strokeWidth="1.5" />
      <path d="M39 58.5 a11 4 0 0 0 22 0" fill="none" stroke="#141414" strokeWidth="1.2" />
      <ellipse cx="50" cy="51" rx="11" ry="4" fill="#fff2a1" stroke="#141414" strokeWidth="1.5" />
    </svg>
  );
}
