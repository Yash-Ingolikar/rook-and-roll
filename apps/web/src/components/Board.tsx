/**
 * The 2D board for chess-based variants, drawn as one SVG that scales to any screen.
 *
 * It only draws and reports clicks: the game page decides what a click means. A 3D board can
 * replace it later by taking the same props.
 */
import { fileOf, rankOf, sqAt, type ChessMove, type ChessState, type Color, type Square } from '@rook-and-roll/engine';
import { LEVEL_TINTS, useBoardTheme, useSettings } from '../settings';

export interface BoardProps {
  state: ChessState;
  /** Which colour sits at the bottom. */
  orientation: Color;
  selected: Square | null;
  /** Legal moves of the selected piece, to draw as hints. */
  hints: ChessMove[];
  lastMove?: { from: Square; to: Square } | null;
  /** Square of a King in check, drawn in red. */
  checkSquare?: Square | null;
  /** Squares the selected King may not step on because they are attacked. */
  dangerSquares?: Square[];
  onSquareClick(square: Square): void;
}

const SIZE = 100;
const FILES = 'abcdefgh';

export function Board({ state, orientation, selected, hints, lastMove, checkSquare, dangerSquares = [], onSquareClick }: BoardProps) {
  const theme = useBoardTheme();
  const showCoordinates = useSettings((s) => s.showCoordinates);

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
        return (
          <g key={s} onClick={() => onSquareClick(s)} style={{ cursor: 'pointer' }}>
            <rect x={x} y={y} width={SIZE} height={SIZE} fill={light ? theme.light : theme.dark} />
            {piece && piece.level > 1 && (
              <rect x={x} y={y} width={SIZE} height={SIZE} fill={LEVEL_TINTS[piece.level as 2 | 3]} />
            )}
            {isLast && <rect x={x} y={y} width={SIZE} height={SIZE} fill={theme.lastMove} />}
            {selected === s && <rect x={x} y={y} width={SIZE} height={SIZE} fill={theme.selected} />}
            {checkSquare === s && (
              <rect x={x} y={y} width={SIZE} height={SIZE} fill="url(#check-glow)" />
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

      {squares.map((s) => {
        const piece = state.board[s];
        if (!piece) return null;
        const { x, y } = pos(s);
        return (
          <g key={piece.id} pointerEvents="none">
            <image href={`/pieces/${piece.color}${piece.kind}.svg`} x={x + 4} y={y + 4} width={92} height={92} />
            {piece.level > 1 && (
              <g>
                <circle cx={x + 84} cy={y + 16} r={13} fill={piece.level === 3 ? '#7e22ce' : '#1d4ed8'} stroke="#fff" strokeWidth={2.5} />
                <text x={x + 84} y={y + 21.5} textAnchor="middle" fontSize={15} fontWeight={800} fill="#fff">
                  {piece.level === 3 ? 'M' : '2'}
                </text>
              </g>
            )}
          </g>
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
