/**
 * An online game in the browser: one WebSocket to the game's server room, kept alive and
 * reconnected automatically, turned into the same `GameController` a local game gives pages.
 *
 * The server decides everything. This hook sends what the player wants to do, and shows the
 * history and clock the server sends back. It never applies a move itself, so the two players can
 * never disagree about the game.
 *
 * Reconnecting: if the connection drops (phone locked, network change), it reconnects with growing
 * waits (0.5 s up to 5 s), says hello again with the saved seat token, and gets the full history.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AnyVariant, Color } from '@rook-and-roll/engine';
import type { ClientMessage, PublicGame, ServerMessage, WireEntry } from '@rook-and-roll/online';
import { getIdToken, useAuth } from '../auth';
import type { ConnectionState, GameController, HistoryEntry } from '../game/controller';
import { gameSocketUrl, inviteUrlFor, savedSeatToken, saveSeatToken } from './api';

/** The raw connection: what the server has told us so far. Variant-agnostic. */
export interface OnlineConnection {
  id: string;
  game: PublicGame | null;
  history: WireEntry[];
  seat: Color | null;
  connection: ConnectionState;
  /** `Date.now() + offset` = the server's clock. */
  offset: number;
  error: string | null;
  /** The room does not exist (bad or expired link). */
  missing: boolean;
  send(msg: ClientMessage): void;
}

const PING_EVERY_MS = 20_000;
/** No message for this long: the connection is dead even if the browser hasn't noticed. */
const SILENCE_LIMIT_MS = 45_000;

export function useOnlineConnection(id: string): OnlineConnection {
  const [game, setGame] = useState<PublicGame | null>(null);
  const [history, setHistory] = useState<WireEntry[]>([]);
  const [seat, setSeat] = useState<Color | null>(null);
  const [connection, setConnection] = useState<ConnectionState>('connecting');
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const guestName = useAuth((s) => s.displayName);
  const nameRef = useRef(guestName);
  nameRef.current = guestName;

  useEffect(() => {
    let stopped = false;
    let attempt = 0;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let pingTimer: ReturnType<typeof setInterval> | undefined;
    let lastHeard = Date.now();
    let buffer: WireEntry[] = [];

    const connect = () => {
      if (stopped) return;
      const ws = new WebSocket(gameSocketUrl(id));
      wsRef.current = ws;
      let welcomed = false;

      ws.onopen = async () => {
        attempt = 0;
        lastHeard = Date.now();
        const idToken = await getIdToken();
        if (ws.readyState !== WebSocket.OPEN) return;
        ws.send(JSON.stringify({ type: 'hello', token: savedSeatToken(id), name: nameRef.current, idToken } satisfies ClientMessage));
      };

      ws.onmessage = (event) => {
        lastHeard = Date.now();
        let msg: ServerMessage;
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }
        switch (msg.type) {
          case 'welcome':
            welcomed = true;
            setSeat(msg.seat);
            if (msg.token) saveSeatToken(id, msg.token);
            setConnection('open');
            break;
          case 'history':
            if (msg.from === 0) buffer = [];
            buffer.push(...msg.entries);
            if (msg.done) setHistory(buffer);
            break;
          case 'update':
            setGame(msg.game);
            setOffset(msg.serverNow - Date.now());
            if (msg.entry) {
              const { ply, value } = msg.entry;
              setHistory((h) => {
                if (ply === h.length) return [...h, value];
                if (ply < h.length) return h; // already have it
                ws.close(4000, 'gap'); // missed something: reconnect for the full history
                return h;
              });
            }
            break;
          case 'error':
            setError(msg.message);
            break;
          case 'pong':
            break;
        }
      };

      ws.onclose = (event) => {
        if (wsRef.current === ws) wsRef.current = null;
        if (stopped) return;
        // The server never upgraded: the room doesn't exist.
        if (!welcomed && event.code === 1006 && attempt >= 2) {
          void fetch(`/api/games/${encodeURIComponent(id)}`).then((r) => r.status === 404 && setMissing(true));
        }
        setConnection('reconnecting');
        const wait = Math.min(5000, 500 * 2 ** attempt++);
        retryTimer = setTimeout(connect, wait);
      };
    };

    connect();
    pingTimer = setInterval(() => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      if (Date.now() - lastHeard > SILENCE_LIMIT_MS) return ws.close(4001, 'silent');
      ws.send(JSON.stringify({ type: 'ping' } satisfies ClientMessage));
    }, PING_EVERY_MS);

    // Coming back to the tab or the network: reconnect now instead of waiting for the next retry.
    const wake = () => {
      if (document.visibilityState === 'hidden') return;
      if (!wsRef.current) {
        clearTimeout(retryTimer);
        attempt = 0;
        connect();
      }
    };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);

    return () => {
      stopped = true;
      clearTimeout(retryTimer);
      clearInterval(pingTimer);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake);
      wsRef.current?.close(1000, 'left');
      wsRef.current = null;
    };
  }, [id]);

  // Notices fade after a few seconds.
  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(null), 4000);
    return () => clearTimeout(t);
  }, [error]);

  const send = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current;
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
    else setError('Not connected. Reconnecting…');
  }, []);

  return { id, game, history, seat, connection, offset, error, missing, send };
}

/** Turns a connection into the controller pages use, for a known variant. */
export function useOnlineGame<State, Move>(variant: AnyVariant, conn: OnlineConnection): GameController<State, Move> {
  const { game, seat, send } = conn;
  const history = conn.history as HistoryEntry<State, Move>[];
  const current = history[history.length - 1];
  const status = game!.status;
  const waiting = !game!.seats.w || !game!.seats.b;
  const ply = history.length - 1;

  // Sent a move and waiting for the server's answer: don't let a second tap send another.
  const [sentAt, setSentAt] = useState<number | null>(null);
  useEffect(() => setSentAt(null), [ply, conn.error]);

  const myTurn = !!seat && status.kind === 'playing' && !waiting && conn.connection === 'open' && variant.turn(current.state) === seat;
  const legalMoves = useMemo(
    () => (myTurn && sentAt === null ? (variant.legalMoves(current.state) as Move[]) : []),
    [myTurn, sentAt, variant, current],
  );

  const play = useCallback(
    (move: Move) => {
      setSentAt(ply);
      send({ type: 'move', move, ply });
    },
    [send, ply],
  );

  const names = useMemo(() => {
    const label = (c: Color) => game!.seats[c]?.name ?? game!.invited?.name ?? 'Waiting for a player';
    return { w: label('w'), b: label('b') };
  }, [game]);

  return {
    variant,
    state: current.state,
    lastMove: current.move,
    status,
    legalMoves,
    moves: history.slice(1).map((e) => e.move as Move),
    history,
    play,
    clock: game!.clock ? { clock: game!.clock, offset: conn.offset } : null,
    perspective: seat ?? 'w',
    names,
    local: null,
    bot: null,
    online: {
      seat,
      game: game!,
      connection: conn.connection,
      waiting,
      inviteUrl: inviteUrlFor(conn.id),
      error: conn.error,
      resign: () => send({ type: 'resign' }),
      offerDraw: () => send({ type: 'offer-draw' }),
      answerDraw: (accept) => send({ type: 'answer-draw', accept }),
      abort: () => send({ type: 'abort' }),
      rematch: () => send({ type: 'rematch' }),
    },
  };
}

