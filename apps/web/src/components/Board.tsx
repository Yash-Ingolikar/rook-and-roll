/**
 * The 2D board for chess-based variants, drawn as one SVG that scales to any screen.
 *
 * It only draws and reports clicks: the game page decides what a click means. A 3D board can
 * replace it later by taking the same props.
 */
import { useEffect, useRef } from 'react';
import { fileOf, rankOf, sqAt, type ChessMove, type ChessState, type Color, type Square } from '@rook-and-roll/engine';
import { LEVEL_TINTS, useBoardTheme, useSettings } from '../settings';
import { Flag } from './game/Flag';

export interface BoardProps {
  state: ChessState;
  /** Which colour sits at the bottom. */
  orientation: Color;
  selected: Square | null;
  /** Legal moves of the selected piece, to draw as hints. */
  hints: ChessMove[];
  lastMove?: { from: Square; to: Square } | null;
  /** The full last move, for boards that animate it (the 3D board). The 2D board only uses `lastMove`. */
  move?: ChessMove | null;
  /** Square of a King in check, drawn in red. */
  checkSquare?: Square | null;
  /** Squares the selected King may not step on because they are attacked. */
  dangerSquares?: Square[];
  /** Squares of the pieces giving check: ringed in red, with an arrow to the King. */
  checkers?: Square[];
  /** While in check: the pieces that have a legal move, outlined in green. */
  movable?: Square[];
  /** A see-through colour per square (index = square), e.g. Territory owners. Level tints win over it. */
  squareTints?: (string | null)[];
  /** A small white or black pennant per square (index = square), e.g. Territory owners. */
  flags?: (Color | null)[];
  /** "outline" draws the last move as a frame on every square, for boards full of tints. Default "fill". */
  lastMoveStyle?: 'fill' | 'outline';
  onSquareClick(square: Square): void;
}

const SIZE = 100;
const FILES = 'abcdefgh';

export function Board({
  state,
  orientation,
  selected,
  hints,
  lastMove,
  checkSquare,
  dangerSquares = [],
  checkers = [],
  movable = [],
  squareTints,
  flags,
  lastMoveStyle = 'fill',
  onSquareClick,
}: BoardProps) {
  const theme = useBoardTheme();
  const showCoordinates = useSettings((s) => s.showCoordinates);
  const animations = useSettings((s) => s.animations);
  // Pieces slide to their new square. Not when the board flips: every piece would fly across at once.
  const lastOrientation = useRef(orientation);
  const flipped = lastOrientation.current !== orientation;
  useEffect(() => {
    lastOrientation.current = orientation;
  }, [orientation]);
  const slide = animations && !flipped ? 'transform 170ms ease-out' : 'none';

  // Screen position of a square, honouring orientation.
  const pos = (s: Square) => {
    const f = fileOf(s);
    const r = rankOf(s);
    return orientation === 'w' ? { x: f * SIZE, y: (7 - r) * SIZE } : { x: (7 - f) * SIZE, y: r * SIZE };
  };

  const hintBySquare = new Map<Square, ChessMove>();
  for (const m of hints) if (!hintBySquare.has(m.to)) hintBySquare.set(m.to, m);

  const squares: Square[] = [];
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) squares.push(sqAt(f, r));

  return (
    <svg
      viewBox="0 0 800 800"
      className="block w-full h-auto select-none touch-manipulation rounded-md shadow-lg"
      role="grid"
      aria-label="Chess board"
    >
      {squares.map((s) => {
        const { x, y } = pos(s);
        const light = (fileOf(s) + rankOf(s)) % 2 === 1;
        const piece = state.board[s];
        const isLast = lastMove && (lastMove.from === s || lastMove.to === s);
        const tint = piece && piece.level > 1 ? LEVEL_TINTS[piece.level as 2 | 3] : (squareTints?.[s] ?? null);
        // On a tinted square (or a board that asks for it), last move and selection are a frame, so they never hide the tint.
        const framed = !!tint || lastMoveStyle === 'outline';
        const flag = flags?.[s];
        return (
          <g key={s} onClick={() => onSquareClick(s)} style={{ cursor: 'pointer' }}>
            <rect x={x} y={y} width={SIZE} height={SIZE} fill={light ? theme.light : theme.dark} />
            {tint && <rect x={x} y={y} width={SIZE} height={SIZE} fill={tint} />}
            {framed ? (
              (isLast || selected === s) && (
                <>
                  <rect x={x + 4} y={y + 4} width={SIZE - 8} height={SIZE - 8} fill="none" stroke="rgba(0, 0, 0, 0.35)" strokeWidth={10} />
                  <rect x={x + 4} y={y + 4} width={SIZE - 8} height={SIZE - 8} fill="none" stroke={theme.outline} strokeWidth={6} />
                </>
              )
            ) : (
              <>
                {isLast && <rect x={x} y={y} width={SIZE} height={SIZE} fill={theme.lastMove} />}
                {selected === s && <rect x={x} y={y} width={SIZE} height={SIZE} fill={theme.selected} />}
              </>
            )}
            {flag && <Flag x={x} y={y} color={flag} />}
            {checkSquare === s && (
              <rect x={x} y={y} width={SIZE} height={SIZE} fill="url(#check-glow)" />
            )}
            {checkers.includes(s) && (
              <rect x={x + 4} y={y + 4} width={SIZE - 8} height={SIZE - 8} fill="rgba(220, 38, 38, 0.25)" stroke="#dc2626" strokeWidth={6} rx={6} />
            )}
            {movable.includes(s) && selected !== s && (
              <rect x={x + 4} y={y + 4} width={SIZE - 8} height={SIZE - 8} fill="none" stroke="#16a34a" strokeWidth={5} strokeDasharray="14 8" rx={6} />
            )}
            {dangerSquares.includes(s) && (
              <g stroke="rgba(200, 30, 30, 0.7)" strokeWidth={6} strokeLinecap="round">
                <line x1={x + 34} y1={y + 34} x2={x + 66} y2={y + 66} />
                <line x1={x + 66} y1={y + 34} x2={x + 34} y2={y + 66} />
              </g>
            )}
          </g>
        );
      })}

      <defs>
        <marker id="check-arrow" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4" markerHeight="4" orient="auto">
          <path d="M0 0L10 5L0 10z" fill="#dc2626" />
        </marker>
        <radialGradient id="check-glow">
          <stop offset="0%" stopColor="rgba(255, 0, 0, 0.9)" />
          <stop offset="60%" stopColor="rgba(230, 0, 0, 0.5)" />
          <stop offset="100%" stopColor="rgba(200, 0, 0, 0)" />
        </radialGradient>
      </defs>

      {showCoordinates &&
        [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
          const fileSq = orientation === 'w' ? sqAt(i, 0) : sqAt(7 - i, 7);
          const rankSq = orientation === 'w' ? sqAt(0, 7 - i) : sqAt(7, i);
          const fileLight = (fileOf(fileSq) + rankOf(fileSq)) % 2 === 1;
          const rankLight = (fileOf(rankSq) + rankOf(rankSq)) % 2 === 1;
          return (
            <g key={i} fontSize={17} fontWeight={700} pointerEvents="none">
              <text x={i * SIZE + 92} y={794} textAnchor="end" fill={fileLight ? theme.dark : theme.light}>
                {FILES[fileOf(fileSq)]}
              </text>
              <text x={5} y={i * SIZE + 19} fill={rankLight ? theme.dark : theme.light}>
                {rankOf(rankSq) + 1}
              </text>
            </g>
          );
        })}

      {/* Pieces in a fixed order (by id), so a move never reorders the DOM, which would cancel the slide. */}
      {squares
        .flatMap((s) => (state.board[s] ? [{ s, piece: state.board[s]! }] : []))
        .sort((a, b) => (a.piece.id < b.piece.id ? -1 : 1))
        .map(({ s, piece }) => {
          const { x, y } = pos(s);
          return (
            // Keyed by the piece, positioned by a CSS transform, so a move slides the same element.
            <g key={piece.id} pointerEvents="none" style={{ transform: `translate(${x}px, ${y}px)`, transition: slide }}>
              <image href={`/pieces/${piece.color}${piece.kind}.svg`} x={4} y={4} width={92} height={92} />
              {piece.level > 1 && (
                <g>
                  <circle cx={84} cy={16} r={13} fill={piece.level === 3 ? '#7e22ce' : '#1d4ed8'} stroke="#fff" strokeWidth={2.5} />
                  <text x={84} y={21.5} textAnchor="middle" fontSize={15} fontWeight={800} fill="#fff">
                    {piece.level === 3 ? 'M' : '2'}
                  </text>
                </g>
              )}
            </g>
          );
        })}

      {checkSquare != null &&
        checkers.map((c) => {
          const a = pos(c);
          const k = pos(checkSquare);
          const x1 = a.x + SIZE / 2;
          const y1 = a.y + SIZE / 2;
          const dx = k.x - a.x;
          const dy = k.y - a.y;
          const len = Math.hypot(dx, dy);
          // Stop short of the King's centre so the arrowhead sits on the edge of its square.
          const x2 = x1 + dx * (1 - 38 / len);
          const y2 = y1 + dy * (1 - 38 / len);
          return (
            <line
              key={`arrow-${c}`}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke="#dc2626"
              strokeOpacity={0.8}
              strokeWidth={12}
              strokeLinecap="round"
              markerEnd="url(#check-arrow)"
              pointerEvents="none"
            />
          );
        })}

      {[...hintBySquare.entries()].map(([s, m]) => {
        const { x, y } = pos(s);
        const cx = x + SIZE / 2;
        const cy = y + SIZE / 2;
        if (m.captured) {
          return <circle key={s} cx={cx} cy={cy} r={44} fill="none" stroke={theme.hint} strokeWidth={9} pointerEvents="none" />;
        }
        if (m.type === 'power') {
          // Power moves get a diamond so players can tell a new move from a normal one.
          return <rect key={s} x={cx - 12} y={cy - 12} width={24} height={24} transform={`rotate(45 ${cx} ${cy})`} fill={theme.hint} pointerEvents="none" />;
        }
        return <circle key={s} cx={cx} cy={cy} r={15} fill={theme.hint} pointerEvents="none" />;
      })}
    </svg>
  );
}
