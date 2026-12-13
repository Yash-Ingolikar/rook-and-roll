import { describe, expect, it } from 'vitest';
import { sq, type ChessMove } from '@rook-and-roll/engine';
import { GAME_ID_PATTERN, newGameId, Room, type ClientMessage } from '../src';

const T0 = 1_000_000;

function newRoom(timeControl: '1+0' | '3+2' | null = '3+2', variant = 'evolution') {
  const creator = Room.newSeat('Ana');
  const room = Room.create({ id: 'abcdefghjk', variant, timeControl, seed: 7, now: T0, seats: { w: creator } });
  const joined = room.join(null, 'Ben', null, T0);
  return { room, wToken: creator.token, bToken: joined.token! };
}

/** A legal chess move for evolution/territory, matched by squares. */
function chessMove(room: Room, from: string, to: string): ChessMove {
  const m = (room.variant.legalMoves(room.state) as ChessMove[]).find((x) => x.from === sq(from) && x.to === sq(to));
  if (!m) throw new Error(`no move ${from}${to}`);
  return m;
}

const move = (room: Room, from: string, to: string): ClientMessage => ({ type: 'move', move: chessMove(room, from, to), ply: room.record.moves.length });

describe('Room seats', () => {
  it('gives the share link visitor the free seat, then lets later visitors watch', () => {
    const { room, wToken, bToken } = newRoom();
    expect(room.seatOf(wToken)).toBe('w');
    expect(room.seatOf(bToken)).toBe('b');
    expect(room.join(null, 'Cy', null, T0)).toMatchObject({ seat: null, token: null });
  });

  it('gives a returning player their seat back by token (reconnect)', () => {
    const { room, bToken } = newRoom();
    expect(room.join(bToken, 'whatever', null, T0)).toMatchObject({ seat: 'b', token: bToken, changed: false });
  });

  it('cleans names', () => {
    const { room } = newRoom();
    expect(room.record.seats.b!.name).toBe('Ben');
    expect(Room.newSeat('  \u0007x'.padEnd(60, 'y')).name.length).toBe(24);
    expect(Room.newSeat('   ').name).toBe('Guest');
  });

  it('makes short share ids', () => {
    for (let i = 0; i < 50; i++) expect(newGameId()).toMatch(GAME_ID_PATTERN);
  });
});

describe('Room moves', () => {
  it('accepts a legal move from the player to move and refuses everything else', () => {
    const { room } = newRoom();
    expect(room.act('b', move(room, 'e2', 'e4'), T0)).toMatchObject({ ok: false });
    expect(room.act(null, move(room, 'e2', 'e4'), T0)).toMatchObject({ ok: false });
    expect(room.act('w', { type: 'move', move: { from: 12, to: 40 }, ply: 0 }, T0)).toMatchObject({ ok: false });
    expect(room.act('w', { type: 'move', move: 'garbage', ply: 0 }, T0)).toMatchObject({ ok: false });
    const stale = { ...move(room, 'e2', 'e4'), ply: 3 } as ClientMessage;
    expect(room.act('w', stale, T0)).toMatchObject({ ok: false });
    expect(room.act('w', move(room, 'e2', 'e4'), T0)).toMatchObject({ ok: true, ply: 1 });
    expect(room.record.moves).toHaveLength(1);
  });

  it('waits for the opponent to join before the first move', () => {
    const room = Room.create({ id: 'abcdefghjk', variant: 'evolution', timeControl: null, seed: 1, now: T0, seats: { w: Room.newSeat('Ana') } });
    expect(room.act('w', move(room, 'e2', 'e4'), T0)).toMatchObject({ ok: false });
  });

  it('rebuilds the same game from the saved record', () => {
    const { room } = newRoom();
    room.act('w', move(room, 'e2', 'e4'), T0);
    room.act('b', move(room, 'e7', 'e5'), T0 + 10);
    const copy = Room.load(JSON.parse(JSON.stringify(room.record)));
    expect(copy.state).toEqual(room.state);
    expect(copy.historyFor('w').flatMap((p) => p.entries)).toHaveLength(3);
  });

  it('splits long histories into parts', () => {
    const { room } = newRoom(null);
    const pairs = [['g1', 'f3'], ['g8', 'f6'], ['f3', 'g1'], ['f6', 'g8']];
    // Shuffle knights back and forth (repetition ends the game after a while, so stop at 30 moves).
    for (let i = 0; i < 30 && room.playing; i++) {
      const [a, b] = pairs[i % 4];
      room.act(i % 2 === 0 ? 'w' : 'b', move(room, a, b), T0);
    }
    const parts = room.historyFor(null);
    expect(parts.map((p) => p.from)).toEqual(parts.map((_, i) => i * 40));
    expect(parts[parts.length - 1].done).toBe(true);
  });
});

describe('Room clocks', () => {
  it("starts White's clock the moment the second player joins", () => {
    const creator = Room.newSeat('Ana');
    const room = Room.create({ id: 'abcdefghjk', variant: 'evolution', timeControl: '3+2', seed: 1, now: T0, seats: { w: creator } });
    expect(room.record.clock!.running).toBeNull();
    room.join(null, 'Ben', null, T0 + 7000);
    expect(room.record.clock).toMatchObject({ running: 'w', since: T0 + 7000 });
  });

  it('charges the time used and adds the increment when the turn passes', () => {
    const { room } = newRoom('3+2');
    room.act('w', move(room, 'e2', 'e4'), T0 + 5000);
    expect(room.record.clock).toMatchObject({ running: 'b', since: T0 + 5000, remaining: { w: 177_000, b: 180_000 } });
    room.act('b', move(room, 'e7', 'e5'), T0 + 15_000);
    expect(room.record.clock!.remaining.b).toBe(172_000);
    expect(room.nextFlagTime()).toBe(T0 + 15_000 + 177_000);
  });

  it('ends the game on time with the variant timeout rule', () => {
    const { room } = newRoom('1+0');
    room.act('w', move(room, 'e2', 'e4'), T0);
    room.act('b', move(room, 'e7', 'e5'), T0 + 1000);
    expect(room.checkFlag(T0 + 60_000)).toBe(false);
    expect(room.checkFlag(T0 + 61_000)).toBe(true);
    expect(room.status()).toEqual({ kind: 'won', winner: 'b', reason: 'timeout' });
    expect(room.record.clock!.running).toBeNull();
    expect(room.nextFlagTime()).toBeNull();
  });

  it('calls the game off when a player runs out of time before the opponent ever acted', () => {
    const { room } = newRoom('1+0');
    expect(room.checkFlag(T0 + 60_000)).toBe(true);
    expect(room.status()).toEqual({ kind: 'draw', reason: 'game aborted' });
  });

  it('refuses a move that arrives after the flag', () => {
    const { room } = newRoom('1+0');
    room.act('w', move(room, 'e2', 'e4'), T0);
    room.act('b', move(room, 'e7', 'e5'), T0);
    const late = room.act('w', move(room, 'd2', 'd4'), T0 + 61_000);
    expect(late).toMatchObject({ ok: true, changed: true });
    expect(room.record.moves).toHaveLength(2);
    expect(room.status()).toEqual({ kind: 'won', winner: 'b', reason: 'timeout' });
  });

  it('runs the army clock in UNO Chess, so a Reverse swaps clocks along with armies', () => {
    const { room } = newRoom('3+2', 'uno');
    // Player 1 (White army) draws: the White clock starts.
    room.act('w', { type: 'move', move: { type: 'draw' }, ply: 0 }, T0);
    expect(room.record.clock!.running).toBe(room.variant.clockSide!(room.state));
  });
});

describe('Room endings', () => {
  it('resigns', () => {
    const { room } = newRoom();
    expect(room.act('b', { type: 'resign' }, T0)).toMatchObject({ ok: true });
    expect(room.status()).toEqual({ kind: 'won', winner: 'w', reason: 'resignation' });
    expect(room.act('w', move(room, 'e2', 'e4'), T0)).toMatchObject({ ok: false });
  });

  it('offers, declines and accepts draws', () => {
    const { room } = newRoom();
    room.act('w', { type: 'offer-draw' }, T0);
    expect(room.record.drawOffer).toBe('w');
    expect(room.act('w', { type: 'answer-draw', accept: true }, T0)).toMatchObject({ ok: false });
    room.act('b', { type: 'answer-draw', accept: false }, T0);
    expect(room.record.drawOffer).toBeNull();
    room.act('w', { type: 'offer-draw' }, T0);
    room.act('b', { type: 'offer-draw' }, T0); // offering back accepts
    expect(room.status()).toEqual({ kind: 'draw', reason: 'agreement' });
  });

  it('treats a move by the offered player as declining', () => {
    const { room } = newRoom();
    room.act('w', move(room, 'e2', 'e4'), T0);
    room.act('w', { type: 'offer-draw' }, T0);
    room.act('b', move(room, 'e7', 'e5'), T0);
    expect(room.record.drawOffer).toBeNull();
  });

  it('allows an abort only before the second player has acted', () => {
    const { room } = newRoom();
    expect(room.canAbort()).toBe(true);
    room.act('w', move(room, 'e2', 'e4'), T0);
    expect(room.canAbort()).toBe(true);
    room.act('b', move(room, 'e7', 'e5'), T0);
    expect(room.canAbort()).toBe(false);
    expect(room.act('w', { type: 'abort' }, T0)).toMatchObject({ ok: false });
  });

  it('starts a rematch with colours swapped once both ask', () => {
    const { room, wToken, bToken } = newRoom();
    room.act('w', { type: 'resign' }, T0);
    expect(room.act('w', { type: 'rematch' }, T0)).toMatchObject({ ok: true, rematchReady: false });
    expect(room.act('b', { type: 'rematch' }, T0)).toMatchObject({ ok: true, rematchReady: true });
    const next = Room.create(room.rematchOptions('zzzzzzzzzz', 9, T0));
    expect(next.seatOf(wToken)).toBe('b');
    expect(next.seatOf(bToken)).toBe('w');
    expect(next.record.timeControl).toBe('3+2');
  });
});

describe('Room challenges to a friend', () => {
  function challenge() {
    const creator = Room.newSeat('Ana', 'uid-ana');
    const room = Room.create({
      id: 'abcdefghjk',
      variant: 'evolution',
      timeControl: '3+2',
      seed: 7,
      now: T0,
      seats: { w: creator },
      invited: { color: 'b', uid: 'uid-ben', name: 'Ben' },
    });
    return { room, wToken: creator.token };
  }

  it('keeps the free seat for the challenged account only', () => {
    const { room } = challenge();
    expect(room.join(null, 'Guest', null, T0)).toMatchObject({ seat: null });
    expect(room.join(null, 'Cy', 'uid-cy', T0)).toMatchObject({ seat: null });
    expect(room.publicGame({ w: true, b: false }).invited).toEqual({ name: 'Ben', declined: false });
    const ben = room.join(null, 'Ben', 'uid-ben', T0);
    expect(ben).toMatchObject({ seat: 'b', changed: true });
    expect(room.record.clock!.running).toBe('w');
    expect(room.publicGame({ w: true, b: true }).invited).toBeNull();
    expect(room.seatAccounts()).toEqual({ w: { uid: 'uid-ana', name: 'Ana' }, b: { uid: 'uid-ben', name: 'Ben' } });
  });

  it('gives a signed-in player their seat on another device', () => {
    const { room, wToken } = challenge();
    expect(room.join(null, 'Ana', 'uid-ana', T0)).toMatchObject({ seat: 'w', token: wToken, changed: false });
  });

  it('is called off when declined, and can no longer be joined', () => {
    const { room } = challenge();
    expect(room.cancelInvite(true, T0 + 5)).toBe(true);
    expect(room.status()).toEqual({ kind: 'draw', reason: 'game aborted' });
    expect(room.publicGame({ w: true, b: false }).invited).toEqual({ name: 'Ben', declined: true });
    expect(room.join(null, 'Ben', 'uid-ben', T0)).toMatchObject({ seat: null });
    expect(room.cancelInvite(true, T0 + 6)).toBe(false);
  });

  it('cannot be cancelled once the friend has sat down', () => {
    const { room } = challenge();
    room.join(null, 'Ben', 'uid-ben', T0);
    expect(room.cancelInvite(false, T0)).toBe(false);
    expect(room.playing).toBe(true);
  });
});
