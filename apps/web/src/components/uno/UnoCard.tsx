/**
 * A UNO Chess card, drawn as SVG so it looks the same everywhere. Face cards show their number or
 * symbol on the card colour; the back shows a rook, the site's mark.
 */
import type { Uno } from '@rook-and-roll/variants';

type CardColor = Uno.CardColor;

export const CARD_COLORS: Record<CardColor, { bg: string; ink: string }> = {
  red: { bg: '#d9363e', ink: '#b3232b' },
  yellow: { bg: '#f0b400', ink: '#a87a00' },
  green: { bg: '#2c9a4b', ink: '#1f7a39' },
  blue: { bg: '#1f6fd0', ink: '#1858a8' },
  black: { bg: '#2a2725', ink: '#2a2725' },
};

/** What to print on a card: a number, or a symbol for Skip, Reverse and Wild. */
export type Face = Uno.CardKind;

export function UnoCard({
  face,
  color,
  className = 'w-20',
  label,
}: {
  face: Face | 'back';
  color: CardColor;
  className?: string;
  /** Accessible name; defaults to the card's name. */
  label?: string;
}) {
  const c = CARD_COLORS[color];
  const name = label ?? (face === 'back' ? 'Face-down card' : `${color === 'black' ? '' : `${color} `}${faceName(face)} card`);
  return (
    <svg viewBox="0 0 100 140" className={`block h-auto drop-shadow-md ${className}`} role="img" aria-label={name}>
      <rect x={1} y={1} width={98} height={138} rx={11} fill="#fffdf8" stroke="rgba(0,0,0,0.15)" strokeWidth={1.5} />
      {face === 'back' ? (
        <>
          <rect x={6} y={6} width={88} height={128} rx={8} fill="#2a2725" />
          <rect x={11} y={11} width={78} height={118} rx={5} fill="none" stroke="#d9363e" strokeWidth={2} strokeDasharray="5 4" />
          <circle cx={50} cy={70} r={28} fill="#d9363e" />
          <image href="/pieces/wr.svg" x={28} y={48} width={44} height={44} />
        </>
      ) : (
        <>
          <rect x={6} y={6} width={88} height={128} rx={8} fill={c.bg} />
          <circle cx={50} cy={70} r={31} fill="#fffdf8" />
          <Symbol face={face} ink={c.ink} cx={50} cy={70} size={1} />
          <Corner face={face} x={16} y={24} />
          <g transform="rotate(180 50 70)">
            <Corner face={face} x={16} y={24} />
          </g>
        </>
      )}
    </svg>
  );
}

export function faceName(face: Face): string {
  if (face === 'skip') return 'Skip';
  if (face === 'reverse') return 'Reverse';
  if (face === 'wild') return 'Wild';
  return face;
}

function Corner({ face, x, y }: { face: Face; x: number; y: number }) {
  if (face === 'skip' || face === 'reverse' || face === 'wild') {
    return (
      <g transform={`translate(${x} ${y - 6}) scale(0.32) translate(-50 -70)`}>
        <Symbol face={face} ink="#fffdf8" cx={50} cy={70} size={1} plain />
      </g>
    );
  }
  return (
    <text x={x} y={y} textAnchor="middle" fontSize={17} fontWeight={900} fill="#fffdf8">
      {face}
    </text>
  );
}

/** The big centre mark. `plain` draws it in one colour, for the corners. */
function Symbol({ face, ink, cx, cy, plain = false }: { face: Face; ink: string; cx: number; cy: number; size: number; plain?: boolean }) {
  if (face === 'skip') {
    return (
      <g fill="none" stroke={ink} strokeWidth={7}>
        <circle cx={cx} cy={cy} r={17} />
        <line x1={cx - 12} y1={cy + 12} x2={cx + 12} y2={cy - 12} />
      </g>
    );
  }
  if (face === 'reverse') {
    // Two arrows pointing opposite ways: the armies swap.
    return (
      <g fill="none" stroke={ink} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" transform={`rotate(-30 ${cx} ${cy})`}>
        <path d={`M${cx - 17} ${cy - 8} H${cx + 15} M${cx + 7} ${cy - 16} L${cx + 15} ${cy - 8} L${cx + 7} ${cy}`} />
        <path d={`M${cx + 17} ${cy + 8} H${cx - 15} M${cx - 7} ${cy} L${cx - 15} ${cy + 8} L${cx - 7} ${cy + 16}`} />
      </g>
    );
  }
  if (face === 'wild') {
    if (plain) return <circle cx={cx} cy={cy} r={18} fill="none" stroke={ink} strokeWidth={7} />;
    const r = 22;
    const q = (a: number, color: string) => {
      const a0 = (a * Math.PI) / 2;
      const a1 = ((a + 1) * Math.PI) / 2;
      return (
        <path
          key={a}
          d={`M${cx} ${cy} L${cx + r * Math.cos(a0)} ${cy + r * Math.sin(a0)} A${r} ${r} 0 0 1 ${cx + r * Math.cos(a1)} ${cy + r * Math.sin(a1)} Z`}
          fill={color}
        />
      );
    };
    return <g>{[CARD_COLORS.red.bg, CARD_COLORS.blue.bg, CARD_COLORS.yellow.bg, CARD_COLORS.green.bg].map((color, i) => q(i, color))}</g>;
  }
  return (
    <text x={cx} y={cy + 13} textAnchor="middle" fontSize={face.length > 1 ? 32 : 40} fontWeight={900} fill={ink}>
      {face}
    </text>
  );
}
