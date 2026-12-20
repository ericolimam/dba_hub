import { cn } from "@/lib/utils";

// Linhas no estilo dos mapas de metro (troços retos e curvas a 45°)
const MAIN_LINE = "M -40 640 H 120 L 260 500 V 230 L 370 120 H 640";
const LINES = [
  { d: "M -40 330 H 170 L 340 500 H 640", opacity: 0.16 },
  { d: "M 90 -40 V 170 L 200 280 V 820", opacity: 0.1 },
  { d: "M 640 300 H 500 L 420 380 V 820", opacity: 0.12 },
  { d: "M -40 80 H 60 L 170 190 H 330 L 430 -40", opacity: 0.08 },
];
const STATIONS: [number, number][] = [
  [120, 640],
  [260, 500],
  [260, 360],
  [260, 230],
  [370, 120],
  [520, 120],
];
const TERMINI: [number, number][] = [
  [20, 640],
  [600, 120],
];
const OTHER_STATIONS: [number, number][] = [
  [170, 330],
  [340, 500],
  [520, 500],
  [200, 280],
  [200, 650],
  [500, 300],
  [420, 600],
  [90, 120],
];

/**
 * Fundo temático da TML: uma rede de transportes estilizada, com a linha principal em
 * amarelo e um "comboio" a percorrê-la (desligado com movimento reduzido).
 */
export function TransitMap({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 600 800"
      preserveAspectRatio="xMidYMid slice"
      className={cn("pointer-events-none", className)}
    >
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        {LINES.map((line) => (
          <path key={line.d} d={line.d} stroke="white" strokeOpacity={line.opacity} strokeWidth={8} />
        ))}
        <path d={MAIN_LINE} stroke="var(--tml-yellow)" strokeOpacity={0.85} strokeWidth={14} />
      </g>
      {OTHER_STATIONS.map(([cx, cy]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={6} fill="var(--tml-black)" stroke="white" strokeOpacity={0.3} strokeWidth={3} />
      ))}
      {STATIONS.map(([cx, cy]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={7} fill="white" stroke="var(--tml-black)" strokeWidth={3} />
      ))}
      {TERMINI.map(([cx, cy]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={16} fill="var(--tml-black)" stroke="var(--tml-yellow)" strokeWidth={5} />
      ))}
      <g className="motion-reduce:hidden">
        <circle r={9} fill="var(--tml-black)" stroke="white" strokeWidth={3}>
          <animateMotion dur="14s" repeatCount="indefinite" path={MAIN_LINE} keyPoints="0;1" keyTimes="0;1" />
        </circle>
      </g>
    </svg>
  );
}

/** Silhueta da Ponte 25 de Abril sobre o Tejo, para o rodapé do painel. */
export function LisbonBridge({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 600 120" preserveAspectRatio="xMidYMax slice" className={cn("pointer-events-none", className)}>
      <g fill="none" stroke="white" strokeLinecap="round">
        {/* Torres */}
        <path d="M 170 20 V 92 M 186 20 V 92 M 170 34 H 186 M 170 56 H 186" strokeWidth={4} strokeOpacity={0.35} />
        <path d="M 414 20 V 92 M 430 20 V 92 M 414 34 H 430 M 414 56 H 430" strokeWidth={4} strokeOpacity={0.35} />
        {/* Cabos principais */}
        <path d="M -10 70 Q 90 82 178 22 Q 300 100 422 22 Q 510 82 610 70" strokeWidth={2.5} strokeOpacity={0.35} />
        {/* Pendurais */}
        <path
          d="M 210 47 V 74 M 240 62 V 74 M 270 70 V 74 M 330 70 V 74 M 360 62 V 74 M 390 47 V 74 M 120 60 V 74 M 60 70 V 74 M 480 60 V 74 M 540 70 V 74"
          strokeWidth={1.5}
          strokeOpacity={0.25}
        />
        {/* Tabuleiro */}
        <path d="M -10 76 H 610" strokeWidth={5} strokeOpacity={0.4} />
        {/* Tejo */}
        <path d="M -10 100 Q 40 94 90 100 T 190 100 T 290 100 T 390 100 T 490 100 T 610 100" strokeWidth={2} strokeOpacity={0.15} />
        <path d="M -10 112 Q 40 106 90 112 T 190 112 T 290 112 T 390 112 T 490 112 T 610 112" strokeWidth={2} strokeOpacity={0.1} />
      </g>
    </svg>
  );
}
