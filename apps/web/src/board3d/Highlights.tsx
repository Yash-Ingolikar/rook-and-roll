/**
 * The 2D board's square markings, laid flat on the 3D board: selected piece, last move, legal
 * moves (dots, rings for captures), the King in check, checking pieces, pieces that can answer a
 * check, and squares the selected King must not step on.
 */
import type { Square } from '@rook-and-roll/engine';
import type { BoardTheme } from '../settings';
import type { BoardProps } from '../components/Board';
import { squareToWorld } from './coords';

/** "rgba(r, g, b, a)" or "#hex" → a colour and opacity three.js understands. */
export function splitColor(css: string): { color: string; opacity: number } {
  const m = css.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+))?\s*\)/);
  if (!m) return { color: css, opacity: 1 };
  return { color: `rgb(${m[1]}, ${m[2]}, ${m[3]})`, opacity: m[4] === undefined ? 1 : Number(m[4]) };
}

const RED = '#dc2626';
const GREEN = '#16a34a';

function Flat({ square, y = 0.004, children }: { square: Square; y?: number; children: React.ReactNode }) {
  const { x, z } = squareToWorld(square);
  return (
    <mesh position={[x, y, z]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
      {children}
    </mesh>
  );
}

function Fill({ square, css, y }: { square: Square; css: string; y?: number }) {
  const { color, opacity } = splitColor(css);
  return (
    <Flat square={square} y={y}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} />
    </Flat>
  );
}

function Ring({ square, color, opacity = 1, inner, outer, y }: { square: Square; color: string; opacity?: number; inner: number; outer: number; y?: number }) {
  return (
    <Flat square={square} y={y}>
      <ringGeometry args={[inner, outer, 32]} />
      <meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} />
    </Flat>
  );
}

export function Highlights({
  selected,
  hints,
  lastMove,
  checkSquare,
  dangerSquares = [],
  checkers = [],
  movable = [],
  theme,
}: BoardProps & { theme: BoardTheme }) {
  const hint = splitColor(theme.hint);
  const targets = new Map<Square, boolean>();
  for (const m of hints) targets.set(m.to, targets.get(m.to) || !!m.captured);
  return (
    <group>
      {lastMove && <Fill square={lastMove.from} css={theme.lastMove} />}
      {lastMove && <Fill square={lastMove.to} css={theme.lastMove} />}
      {selected !== null && <Fill square={selected} css={theme.selected} y={0.005} />}
      {checkSquare != null && <Fill square={checkSquare} css="rgba(230, 0, 0, 0.65)" y={0.006} />}
      {checkers.map((s) => (
        <Ring key={`c${s}`} square={s} color={RED} inner={0.36} outer={0.46} y={0.007} />
      ))}
      {movable
        .filter((s) => s !== selected)
        .map((s) => (
          <Ring key={`m${s}`} square={s} color={GREEN} inner={0.4} outer={0.46} y={0.007} />
        ))}
      {[...targets].map(([s, capture]) =>
        capture ? (
          <Ring key={`h${s}`} square={s} color={hint.color} opacity={Math.min(1, hint.opacity * 2)} inner={0.38} outer={0.47} y={0.008} />
        ) : (
          <Ring key={`h${s}`} square={s} color={hint.color} opacity={Math.min(1, hint.opacity * 2)} inner={0} outer={0.15} y={0.008} />
        ),
      )}
      {dangerSquares.map((s) => {
        const { x, z } = squareToWorld(s);
        return (
          <group key={`d${s}`} position={[x, 0.009, z]} rotation={[-Math.PI / 2, 0, 0]}>
            {[Math.PI / 4, -Math.PI / 4].map((r) => (
              <mesh key={r} rotation={[0, 0, r]}>
                <planeGeometry args={[0.45, 0.07]} />
                <meshBasicMaterial color="#c81e1e" transparent opacity={0.75} depthWrite={false} />
              </mesh>
            ))}
          </group>
        );
      })}
    </group>
  );
}
