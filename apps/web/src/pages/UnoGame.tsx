/**
 * UNO Chess, on one screen or online (the controller says which). Player 1 starts with White, Player 2 with Black; a Reverse swaps armies,
 * so the page always names the player and the army they move now.
 */
import { useMemo, useState } from 'react';
import { attackersOf, findKing, inCheck, opposite, type ChessMove, type Color, type VariantStatus } from '@rook-and-roll/engine';
import { uno, Uno } from '@rook-and-roll/variants';
import { Board } from '../components/Board';
import { ChoiceOverlay } from '../components/game/ChoiceOverlay';
import { GameActions } from '../components/game/GameActions';
import { boardBars } from '../components/game/PlayerBar';
import { CheckPanel, describeAttackers, GameShell, movableText, resultScore, resultText, StatusBanner } from '../components/game/ui';
import { UnoRules } from '../components/rules/UnoRules';
import { CARD_COLORS, UnoCard } from '../components/uno/UnoCard';
import { chessMoveSounds, useGameSounds, type SoundName } from '../game/sounds';
import { useChessInput } from '../game/useChessInput';
import type { GameController, HistoryEntry } from '../game/controller';

type State = Uno.UnoState;
type Move = Uno.UnoMove;

const DEFAULT_PLAYERS: Record<Color, string> = { w: 'Player 1', b: 'Player 2' };
type Names = Record<Color, string>;
const ARMY: Record<Color, string> = { w: 'White', b: 'Black' };

export function UnoGame({ game }: { game: GameController<State, Move> }) {
  const { state, status, history } = game;
  // Online, players are called by name; on one screen, Player 1 and Player 2.
  const PLAYER = game.names ?? DEFAULT_PLAYERS;
  const { chess, phase } = state;
  const playing = status.kind === 'playing';
  const seat = Uno.playerToAct(state);
  const who = `${PLAYER[seat]} (${ARMY[chess.turn]})`;

  const chessMoves = useMemo(
    () => game.legalMoves.flatMap((m) => (m.type === 'chess' ? [m.move] : [])),
    [game.legalMoves],
  );
  const input = useChessInput({ state: chess, legal: chessMoves, play: (move: ChessMove) => game.play({ type: 'chess', move }) });
  // You sit at the bottom (Player 1 on one screen). A Reverse hands you the other army, so the
  // board turns with it: your own army always faces you. Flip board turns it on top of that.
  const [flipped, setFlipped] = useState(false);
  const myArmy = Uno.armyOf(state, game.perspective);
  const orientation: Color = flipped ? opposite(myArmy) : myArmy;
  const [showRules, setShowRules] = useState(false);

  useGameSounds(history, status, unoSounds);

  // At most one King is ever in check: the army to move's, or (after a Skip or Reverse) the other's.
  const checkedArmy: Color | null = inCheck(chess, chess.turn) ? chess.turn : inCheck(chess, opposite(chess.turn)) ? opposite(chess.turn) : null;
  const checkSquare = checkedArmy ? findKing(chess.board, checkedArmy) : null;
  const checkers = checkedArmy && checkSquare !== null ? attackersOf(chess.board, checkSquare, opposite(checkedArmy)) : [];
  const answering = playing && checkedArmy === chess.turn && phase.kind === 'move';
  const movable = answering ? [...new Set(chessMoves.map((m) => m.from))] : [];

  let banner: string;
  if (!playing) banner = resultText(status, PLAYER);
  else if (phase.kind === 'draw') banner = `${who}: draw a card`;
  else if (phase.kind === 'pick') banner = `${PLAYER[seat]}: pick a card to play`;
  else if (phase.kind === 'wild') banner = `${PLAYER[seat]}: choose what the Wild does`;
  else banner = `${who}: move ${phase.total - phase.left + 1} of ${phase.total}`;

  const prev = history.length > 1 ? history[history.length - 2].state : null;
  const justReversed = !!prev && prev.swapped !== state.swapped;

  return (
    <GameShell
      title="UNO Chess"
      board={
        <Board
          state={chess}
          orientation={orientation}
          selected={input.selected}
          hints={input.hints}
          lastMove={lastChessMove(history)}
          checkSquare={checkSquare}
          checkers={checkers.map((c) => c.square)}
          movable={movable}
          onSquareClick={input.onSquareClick}
        />
      }
      {...boardBars(game, orientation, PLAYER, (army) => Uno.seatOf(state, army), (army) => `${ARMY[army]} army`)}
      overlay={input.choice && <ChoiceOverlay moves={input.choice} onChoose={input.choose} onCancel={input.cancelChoice} />}
    >
      <StatusBanner status={status}>{banner}</StatusBanner>

      <Table state={state} playing={playing} legal={game.legalMoves} play={game.play} justReversed={justReversed} names={PLAYER} />

      {checkedArmy && playing && (
        <CheckPanel
          heading={
            checkedArmy === chess.turn
              ? `${who} is in check from ${describeAttackers(chess.board, checkers)}.`
              : `${ARMY[checkedArmy]}'s King stays in check from ${describeAttackers(chess.board, checkers)}.`
          }
        >
          {checkedArmy === chess.turn ? (
            <>
              <p>Your first move must get out of check.</p>
              {answering && <p>Pieces that can move: {movableText(chess.board, movable)}.</p>}
            </>
          ) : (
            <p>
              {PLAYER[Uno.seatOf(state, checkedArmy)]} must get out of it on their next turn. The King can never be
              captured, and check does not end this turn.
            </p>
          )}
        </CheckPanel>
      )}

      <GameActions
        game={game}
        names={PLAYER}
        player={seat}
        clear={input.clear}
        flip={() => setFlipped((f) => !f)}
        openRules={() => setShowRules(true)}
      />

      <TurnLog history={history} names={PLAYER} status={status} />

      <UnoRules open={showRules} onClose={() => setShowRules(false)} />
    </GameShell>
  );
}

/** The felt: both players, the draw pile, the card in play, and what to do with it. */
function Table({
  state,
  playing,
  legal,
  play,
  justReversed,
  names,
}: {
  state: State;
  playing: boolean;
  /** Empty when you may not act (not your turn online). */
  legal: Move[];
  play(m: Move): void;
  justReversed: boolean;
  names: Names;
}) {
  const { phase } = state;
  const seat = Uno.playerToAct(state);
  const canAct = playing && legal.length > 0;
  const canDraw = canAct && phase.kind === 'draw';

  return (
    <section
      aria-label="Card table"
      className="rounded-2xl p-4 text-white shadow-md"
      style={{ background: 'radial-gradient(120% 90% at 50% 0%, #2b6a4f 0%, #1c4a37 55%, #153a2b 100%)' }}
    >
      <div className="mb-4 grid grid-cols-2 gap-2">
        {(['w', 'b'] as const).map((p) => (
          <PlayerChip key={p} name={names[p]} army={Uno.armyOf(state, p)} active={playing && seat === p} skipped={state.skipped === p} />
        ))}
      </div>

      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={() => canDraw && play({ type: 'draw' })}
          disabled={!canDraw}
          aria-label={`Draw a card. ${state.deck.length} left in the pile`}
          className={`relative shrink-0 rounded-xl transition focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white ${
            canDraw ? 'hover:-translate-y-1' : 'cursor-default'
          }`}
        >
          <UnoCard face="back" color="black" className="w-20" label="" />
          <span className="absolute -right-2 -top-2 rounded-full bg-white px-1.5 text-xs font-bold tabular-nums text-stone-800 shadow">
            {state.deck.length}
          </span>
        </button>

        <div className="shrink-0">
          {state.current ? (
            <UnoCard face={state.current.kind as Uno.CardKind} color={state.current.color} className="w-24" />
          ) : (
            <div className="grid aspect-[5/7] w-24 place-items-center rounded-xl border-2 border-dashed border-white/30 text-center text-xs text-white/60">
              No card yet
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 text-sm">
          <TurnState state={state} playing={playing} />
        </div>
      </div>

      {canDraw && (
        <button
          type="button"
          onClick={() => play({ type: 'draw' })}
          className="mt-4 w-full rounded-xl bg-white py-2.5 text-base font-bold text-emerald-900 shadow transition hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          Draw a card
        </button>
      )}

      {phase.kind === 'pick' && canAct && (
        <div className="mt-4">
          <p className="mb-2 text-sm font-semibold text-white/85">Pick the card to play. The others are used.</p>
          <div className="flex flex-wrap gap-2">
            {phase.options.map((card, index) => (
              <button
                key={card.id}
                type="button"
                onClick={() => play({ type: 'pick', index, card })}
                className="rounded-xl transition hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <UnoCard face={card.kind as Uno.CardKind} color={card.color} className="w-16" />
              </button>
            ))}
          </div>
        </div>
      )}

      {phase.kind === 'wild' && canAct && (
        <div className="mt-4">
          <p className="mb-2 text-sm font-semibold text-white/85">Play the Wild as:</p>
          <div className="flex flex-wrap gap-2">
            {Uno.WILD_CHOICES.map((effect) => (
              <button
                key={effect}
                type="button"
                onClick={() => play({ type: 'wild', effect })}
                className="rounded-xl transition hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <UnoCard face={String(effect) as Uno.CardKind} color="black" className="w-14" />
              </button>
            ))}
          </div>
        </div>
      )}

      <Notices state={state} justReversed={justReversed} playing={playing} names={names} />
    </section>
  );
}

function PlayerChip({ name, army, active, skipped }: { name: string; army: Color; active: boolean; skipped: boolean }) {
  return (
    <div
      className={`flex items-center gap-2 rounded-xl px-2.5 py-2 transition ${
        active ? 'bg-white text-stone-900 shadow-lg ring-2 ring-amber-300' : 'bg-white/10 text-white/85'
      }`}
    >
      <img src={`/pieces/${army}k.svg`} alt="" className="h-8 w-8 shrink-0" />
      {/* After a Reverse the player moves the other army: the King icon and the label follow the army. */}
      <div className="min-w-0 leading-tight">
        <div className="truncate font-bold">{name}</div>
        <div className={`text-xs ${active ? 'text-stone-500' : 'text-white/65'}`}>
          {skipped ? 'Turn skipped' : `${ARMY[army]} army`}
        </div>
      </div>
    </div>
  );
}

/** Beside the card in play: what it means right now. */
function TurnState({ state, playing }: { state: State; playing: boolean }) {
  const { phase } = state;
  if (!playing) return <p className="font-semibold text-white/85">Game over.</p>;
  if (phase.kind === 'move') {
    const done = phase.total - phase.left;
    return (
      <div>
        <p className="font-bold">
          Move {done + 1} of {phase.total}
        </p>
        <div className="mt-1.5 flex gap-1.5" aria-hidden="true">
          {Array.from({ length: phase.total }, (_, i) => (
            <span key={i} className={`h-2.5 w-2.5 rounded-full ${i < done ? 'bg-white' : i === done ? 'bg-amber-300' : 'bg-white/25'}`} />
          ))}
        </div>
        {phase.skip && <p className="mt-1.5 text-white/75">Then the other player's turn is skipped.</p>}
      </div>
    );
  }
  if (phase.kind === 'draw') return <p className="text-white/80">Tap the pile to draw.</p>;
  if (phase.kind === 'pick') return <p className="text-white/80">{state.current?.kind} drawn: choose one.</p>;
  return <p className="text-white/80">Wild: choose Skip, Reverse, 1, 2 or 3.</p>;
}

/** Short notes for what just happened and the rule that matters next. */
function Notices({ state, justReversed, playing, names: PLAYER }: { state: State; justReversed: boolean; playing: boolean; names: Names }) {
  if (!playing) return null;
  const notes: string[] = [];
  const seat = Uno.playerToAct(state);
  if (justReversed) notes.push(`Reverse: ${PLAYER[seat]} now moves ${ARMY[state.chess.turn]} and draws again. The board turned with the armies.`);
  if (state.skipped && state.phase.kind === 'draw') notes.push(`${PLAYER[state.skipped]}'s turn was skipped. ${PLAYER[seat]} draws again.`);
  if (state.phase.kind === 'move' && state.phase.total > 1 && state.phase.left > 1) {
    notes.push(
      state.phase.checkEndsTurn
        ? 'A move that gives check ends your turn.'
        : "The other King was already in check, so check won't end your turn.",
    );
  }
  if (notes.length === 0) return null;
  return (
    <ul className="mt-4 space-y-1.5">
      {notes.map((n) => (
        <li key={n} className="rounded-lg bg-black/20 px-3 py-2 text-sm text-amber-100">
          {n}
        </li>
      ))}
    </ul>
  );
}

/** Cards flick; a Reverse whooshes as the armies swap; chess moves sound as in the other modes. */
function unoSounds(before: State, after: State, move: Move): SoundName[] {
  const sounds: SoundName[] = [];
  if (move.type === 'chess') {
    const gaveCheck = inCheck(after.chess, opposite(move.move.color));
    sounds.push(...chessMoveSounds(before.chess.board, after.chess.board, move.move, gaveCheck));
  } else {
    sounds.push('card');
  }
  if (after.swapped !== before.swapped) sounds.push('reverse');
  return sounds;
}

function lastChessMove(history: HistoryEntry<State, Move>[]): ChessMove | null {
  for (let i = history.length - 1; i > 0; i--) {
    const m = history[i].move;
    if (m?.type === 'chess') return m.move;
  }
  return null;
}

interface LoggedTurn {
  number: number;
  seat: Color;
  items: ({ kind: 'card'; card: Uno.Card; text?: string } | { kind: 'move'; text: string; army: Color } | { kind: 'note'; text: string })[];
}

/** Every turn so far: who played, the cards, and the moves. Newest first. */
function TurnLog({ history, names: PLAYER, status }: { history: HistoryEntry<State, Move>[]; names: Names; status: VariantStatus }) {
  const score = resultScore(status);
  const turns: LoggedTurn[] = [];
  for (let i = 1; i < history.length; i++) {
    const before = history[i - 1].state;
    const after = history[i].state;
    const move = history[i].move!;
    let turn = turns[turns.length - 1];
    if (!turn || turn.number !== before.turnNumber) {
      turn = { number: before.turnNumber, seat: Uno.playerToAct(before), items: [] };
      turns.push(turn);
    }
    if (move.type === 'draw' && after.current) turn.items.push({ kind: 'card', card: after.current });
    if (move.type === 'pick') turn.items.push({ kind: 'card', card: move.card, text: 'picked' });
    if (move.type === 'wild') turn.items.push({ kind: 'note', text: `as ${Uno.effectName(move.effect)}` });
    if (move.type === 'chess') turn.items.push({ kind: 'move', text: uno.moveText(move), army: before.chess.turn });
    if (after.swapped !== before.swapped) turn.items.push({ kind: 'note', text: `now ${ARMY[Uno.armyOf(after, turn.seat)]}` });
    if (after.skipped && after.turnNumber !== before.turnNumber) turn.items.push({ kind: 'note', text: `${PLAYER[after.skipped]} skipped` });
  }

  return (
    <div className="max-h-72 overflow-y-auto rounded-xl bg-white px-4 py-3 text-sm shadow-sm">
      {turns.length === 0 ? (
        <p className="text-stone-500">No turns yet. {PLAYER.w} starts with White: draw a card.</p>
      ) : (
        <ol className="space-y-2">
          {score && <li className="text-center font-bold text-stone-800">{score}</li>}
          {[...turns].reverse().map((t) => (
            <li key={t.number} className="grid grid-cols-[2rem_1fr] gap-2">
              <span className="pt-0.5 tabular-nums text-stone-400">{t.number}.</span>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-semibold text-stone-700">{PLAYER[t.seat]}</span>
                {t.items.map((item, i) =>
                  item.kind === 'card' ? (
                    <span
                      key={i}
                      className="rounded-md px-1.5 py-0.5 text-xs font-bold text-white"
                      style={{ background: CARD_COLORS[item.card.color].bg }}
                    >
                      {item.text ? `${item.text} ` : ''}
                      {Uno.cardName(item.card)}
                    </span>
                  ) : item.kind === 'move' ? (
                    <span key={i} className="font-mono text-stone-800">
                      {item.text}
                    </span>
                  ) : (
                    <span key={i} className="text-xs italic text-stone-500">
                      {item.text}
                    </span>
                  ),
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
