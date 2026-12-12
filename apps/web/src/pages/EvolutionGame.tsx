/**
 * Evolution Chess on one screen, two players taking turns.
 */
import { useState } from 'react';
import { Link } from 'react-router';
import { checkersOf, findKing, squareName, type ChessMove, type ChessState, type Color, type Kind, type Square } from '@rook-and-roll/engine';
import { evolution, Evolution } from '@rook-and-roll/variants';
import { Board } from '../components/Board';
import { RulesDialog } from '../components/Rulebook';
import { ThemePicker } from '../components/ThemePicker';
import { useLocalGame } from '../game/useLocalGame';

const PROMOTION_NAMES: Record<string, string> = { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' };

export function EvolutionGame() {
  const game = useLocalGame(evolution);
  const [selected, setSelected] = useState<Square | null>(null);
  const [choice, setChoice] = useState<ChessMove[] | null>(null);
  const [orientation, setOrientation] = useState<Color>('w');
  const [showRules, setShowRules] = useState(false);

  const { state, status } = game;
  const hints = selected === null ? [] : game.legalMoves.filter((m) => m.from === selected);
  const checkSquare = status.kind === 'playing' && status.check ? findKing(state.board, state.turn) : null;
  const selectedPiece = selected === null ? null : state.board[selected];
  const dangerSquares = selectedPiece?.kind === 'k' ? Evolution.kingDangerSquares(state, selected!) : [];
  const inCheckNow = status.kind === 'playing' && !!status.check;
  const checkers = inCheckNow ? checkersOf(state, Evolution.EVOLUTION_RULES) : [];
  const movable = inCheckNow ? [...new Set(game.legalMoves.map((m) => m.from))] : [];

  const onSquareClick = (s: Square) => {
    if (status.kind !== 'playing' || choice) return;
    const candidates = hints.filter((m) => m.to === s);
    if (candidates.length === 1) {
      game.play(candidates[0]);
      setSelected(null);
      return;
    }
    if (candidates.length > 1) {
      setChoice(candidates); // promotion, or hit and run vs stay
      return;
    }
    const p = state.board[s];
    setSelected(p && p.color === state.turn && s !== selected ? s : null);
  };

  const choose = (m: ChessMove) => {
    game.play(m);
    setChoice(null);
    setSelected(null);
  };

  const turnName = state.turn === 'w' ? 'White' : 'Black';
  let banner: string;
  if (status.kind === 'won') banner = `${status.winner === 'w' ? 'White' : 'Black'} wins by ${status.reason}`;
  else if (status.kind === 'draw') banner = `Draw: ${status.reason}`;
  else banner = status.check ? `${turnName} to move, in check` : `${turnName} to move`;

  return (
    <div className="mx-auto max-w-6xl px-3 py-4 sm:px-6">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/" className="text-sm font-semibold text-stone-500 hover:text-stone-800">
            ← All variants
          </Link>
          <h1 className="text-2xl font-extrabold tracking-tight text-stone-900">Evolution Chess</h1>
        </div>
        <ThemePicker />
      </header>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="mx-auto w-full max-w-[min(100%,calc(100vh-180px))]">
          <Board
            state={state}
            orientation={orientation}
            selected={selected}
            hints={hints}
            lastMove={game.lastMove}
            checkSquare={checkSquare}
            dangerSquares={dangerSquares}
            checkers={checkers.map((c) => c.square)}
            movable={movable}
            onSquareClick={onSquareClick}
          />
        </div>

        <aside className="flex flex-col gap-4">
          <div
            className={`rounded-xl px-4 py-3 text-lg font-bold ${
              status.kind === 'playing' ? 'bg-white text-stone-800 shadow-sm' : 'bg-emerald-600 text-white'
            }`}
            role="status"
          >
            {banner}
          </div>

          {inCheckNow && <CheckInfo state={state} checkers={checkers} movable={movable} />}

          {choice && <MoveChoice moves={choice} onChoose={choose} onCancel={() => setChoice(null)} />}

          <div className="flex flex-wrap gap-2">
            <Button onClick={() => { game.undo(); setSelected(null); setChoice(null); }} disabled={!game.canUndo}>
              Undo
            </Button>
            <Button onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}>Flip board</Button>
            <Button onClick={() => { game.reset(); setSelected(null); setChoice(null); }}>New game</Button>
            <Button onClick={() => setShowRules(true)}>How it works</Button>
          </div>

          <Legend />
          <MoveList moves={game.moves} />
        </aside>
      </div>

      <RulesDialog open={showRules} onClose={() => setShowRules(false)} />
    </div>
  );
}

/** Explains a check: who gives it, from where, and which pieces can answer it. */
function CheckInfo({ state, checkers, movable }: { state: ChessState; checkers: { square: Square; power?: string }[]; movable: Square[] }) {
  const pieceAt = (s: Square) => Evolution.PIECE_NAMES[state.board[s]!.kind];
  const who = checkers.map((c) => {
    const how = c.power ? ` using its ${Evolution.POWER_NAMES[c.power as Evolution.PowerId]}` : '';
    return `the ${pieceAt(c.square)} on ${squareName(c.square)}${how}`;
  });
  const side = state.turn === 'w' ? 'White' : 'Black';
  return (
    <div className="rounded-xl border-2 border-red-600 bg-red-50 px-4 py-3 text-sm text-red-900">
      <p className="font-bold">
        {side} is in check from {who.join(' and ')}.
      </p>
      <p className="mt-1">
        {checkers.length > 1
          ? 'Double check: one move has to get out of both checks.'
          : 'Move the King, capture the checking piece, or block the line if it can be blocked. Jumps and leaps cannot be blocked.'}
      </p>
      <p className="mt-1">
        Pieces that can move:{' '}
        {movable.map((s) => `${pieceAt(s)} ${squareName(s)}`).join(', ')}. Tap one to see its moves.
      </p>
    </div>
  );
}

function Button({ children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className="rounded-lg bg-stone-800 px-3 py-2 text-sm font-semibold text-white transition hover:bg-stone-700 disabled:opacity-40"
      {...props}
    >
      {children}
    </button>
  );
}

function MoveChoice({ moves, onChoose, onCancel }: { moves: ChessMove[]; onChoose(m: ChessMove): void; onCancel(): void }) {
  const label = (m: ChessMove) => {
    if (m.promotion) return `Promote to ${PROMOTION_NAMES[m.promotion]}`;
    if (m.hitAndRun) return 'Capture and hop back';
    return 'Capture and stay';
  };
  return (
    <div className="rounded-xl bg-white p-3 shadow-sm">
      <p className="mb-2 text-sm font-semibold text-stone-600">Choose your move</p>
      <div className="flex flex-wrap gap-2">
        {moves.map((m, i) => (
          <button
            key={i}
            type="button"
            onClick={() => onChoose(m)}
            className="rounded-lg border border-stone-300 px-3 py-2 text-sm font-semibold hover:bg-stone-100"
          >
            {m.promotion && <img src={`/pieces/${m.color}${m.promotion as Kind}.svg`} alt="" className="mr-1 inline h-6 w-6" />}
            {label(m)}
          </button>
        ))}
        <button type="button" onClick={onCancel} className="px-3 py-2 text-sm text-stone-500 hover:text-stone-800">
          Cancel
        </button>
      </div>
    </div>
  );
}

function Legend() {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 rounded-xl bg-white px-4 py-3 text-sm text-stone-600 shadow-sm">
      <span className="flex items-center gap-1.5">
        <span className="inline-block h-3.5 w-3.5 rounded-sm bg-blue-600/70" /> Level 2
      </span>
      <span className="flex items-center gap-1.5">
        <span className="inline-block h-3.5 w-3.5 rounded-sm bg-purple-600/70" /> Maxed
      </span>
      <span className="flex items-center gap-1.5">
        <span className="inline-block h-3 w-3 rotate-45 bg-stone-500/60" /> New move
      </span>
    </div>
  );
}

function MoveList({ moves }: { moves: ChessMove[] }) {
  const rows: [string, string?][] = [];
  moves.forEach((m, i) => {
    const text = evolution.moveText(m);
    if (i % 2 === 0) rows.push([text]);
    else rows[rows.length - 1][1] = text;
  });
  return (
    <div className="max-h-64 overflow-y-auto rounded-xl bg-white px-4 py-3 text-sm shadow-sm">
      {rows.length === 0 ? (
        <p className="text-stone-500">No moves yet. White starts.</p>
      ) : (
        <ol className="grid grid-cols-[2.5rem_1fr_1fr] gap-y-1 font-mono">
          {rows.map(([w, b], i) => (
            <li key={i} className="contents">
              <span className="text-stone-400">{i + 1}.</span>
              <span>{w}</span>
              <span>{b ?? ''}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
