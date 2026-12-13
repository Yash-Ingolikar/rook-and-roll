/**
 * `GameRoom`: the Durable Object that runs one online game.
 *
 * - It saves the game (`GameRecord`: seed, seats, moves, clock) in its own storage, so a game
 *   survives restarts and players can come back to it from the share link.
 * - Players connect with a WebSocket. It uses Cloudflare's hibernation API: while nobody is moving,
 *   the object sleeps with the sockets still open, and costs nothing.
 * - The server's clock is the only one that counts. An alarm wakes the object the moment the
 *   running clock would hit zero, so a player who walks away still loses on time.
 * - All game rules are in `Room` (packages/online), tested without a server. This file only moves
 *   messages and records between the network, storage and `Room`.
 */
import { DurableObject } from 'cloudflare:workers';
import type { Color } from '@rook-and-roll/engine';
import { newGameId, Room, type ClientMessage, type GameRecord, type GameSummary, type Invite, type ServerMessage } from '@rook-and-roll/online';
import { verifyIdToken } from './auth';
import type { Env } from './env';

/** What each socket remembers through hibernation. */
interface Attachment {
  /** False until the socket's `hello` arrives. */
  ready: boolean;
  seat: Color | null;
}

export interface CreateOptions {
  id: string;
  variant: string;
  timeControl: GameRecord['timeControl'];
  color: Color;
  name: string;
  uid: string | null;
  /** A challenge: keep the other seat for this friend's account. */
  invited?: Invite | null;
}

/** Biggest message a browser may send. Real messages are well under 1 KB. */
const MAX_MESSAGE_BYTES = 8 * 1024;
/** A connection sending more than this many messages in 10 seconds is cut off (a person sends a few). */
const MAX_MESSAGES_PER_10S = 40;

/** Games nobody has touched for this long are deleted, so storage doesn't grow forever. */
const KEEP_IDLE_GAMES_MS = 30 * 24 * 60 * 60 * 1000;

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0] || 1;

export class GameRoom extends DurableObject<Env> {
  private room: Room | null = null;
  private loading: Promise<Room | null> | null = null;
  /** Message counts per connection, for flood protection. Kept in memory only. */
  private rates = new WeakMap<WebSocket, { since: number; count: number }>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Keep-alive pings are answered by Cloudflare without waking this object, so they cost nothing.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"type":"ping"}', '{"type":"pong"}'));
  }

  /** The game, loaded from storage once per wake-up. Null if this object holds no game. */
  private load(): Promise<Room | null> {
    if (this.room) return Promise.resolve(this.room);
    this.loading ??= this.ctx.storage.get<GameRecord>('game').then((record) => {
      this.room = record ? Room.load(record) : null;
      return this.room;
    });
    return this.loading;
  }

  private async save(room: Room) {
    await this.ctx.storage.put('game', room.record);
    // Wake up when the clock runs out, or, failing that, when the game is old enough to delete.
    const flag = room.nextFlagTime();
    await this.ctx.storage.setAlarm(flag ?? room.record.updatedAt + KEEP_IDLE_GAMES_MS);
  }

  /** Called by the Worker for POST /api/games. Returns the creator's seat token, or null if this id is taken. */
  async create(opts: CreateOptions): Promise<string | null> {
    if (await this.load()) return null;
    const seat = Room.newSeat(opts.name, opts.uid);
    const room = Room.create({
      id: opts.id,
      variant: opts.variant,
      timeControl: opts.timeControl,
      seed: randomSeed(),
      now: Date.now(),
      seats: { [opts.color]: seat },
      invited: opts.invited ?? null,
    });
    this.room = room;
    await this.save(room);
    return seat.token;
  }

  /** Called by another GameRoom to start the rematch here. */
  async createRematch(record: GameRecord): Promise<boolean> {
    if (await this.load()) return false;
    const room = Room.load(record);
    this.room = room;
    await this.save(room);
    return true;
  }

  /**
   * Used as a counter, not a game: the Worker keeps one of these objects per visitor IP address
   * (named "limit:<ip>") to cap how many games one address can create. Returns false when over.
   */
  async rateLimit(max: number, windowMs: number): Promise<boolean> {
    const now = Date.now();
    const hits = ((await this.ctx.storage.get<number[]>('hits')) ?? []).filter((t) => t > now - windowMs);
    if (hits.length >= max) return false;
    hits.push(now);
    await this.ctx.storage.put('hits', hits);
    // Forget this visitor once the window has passed (see alarm()).
    await this.ctx.storage.setAlarm(now + windowMs);
    return true;
  }

  /** A challenge was declined or taken back: call the game off if the friend hasn't sat down yet. */
  async cancelInvite(declined: boolean): Promise<void> {
    const room = await this.load();
    if (!room || !room.cancelInvite(declined, Date.now())) return;
    await this.save(room);
    this.broadcast(room);
  }

  /** The signed-in players in this game (for "add friend" after a game). Server-side only. */
  async seatAccounts(): Promise<ReturnType<Room['seatAccounts']> | null> {
    const room = await this.load();
    return room ? room.seatAccounts() : null;
  }

  async summary(): Promise<GameSummary | null> {
    const room = await this.load();
    return room ? room.summary(this.connectedSeats()) : null;
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    if (!(await this.load())) return new Response('No such game', { status: 404 });
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ ready: false, seat: null } satisfies Attachment);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    const size = typeof data === 'string' ? data.length : data.byteLength;
    if (size > MAX_MESSAGE_BYTES) return ws.close(1009, 'Message too big');
    if (this.flooding(ws)) return ws.close(1008, 'Too many messages');
    const room = await this.load();
    if (!room) return ws.close(1011, 'No such game');
    let msg: ClientMessage;
    try {
      msg = JSON.parse(typeof data === 'string' ? data : new TextDecoder().decode(data));
    } catch {
      return send(ws, { type: 'error', message: 'Bad message.' });
    }
    const att = ws.deserializeAttachment() as Attachment;
    const now = Date.now();

    if (msg.type === 'hello') return this.hello(ws, room, msg);
    if (!att.ready) return send(ws, { type: 'error', message: 'Say hello first.' });
    if (msg.type === 'ping') return send(ws, { type: 'pong' });

    const result = room.act(att.seat, msg, now);
    if (!result.ok) {
      send(ws, { type: 'error', message: result.error });
      // A refused move usually means this player's board is behind: resend the history.
      if (msg.type === 'move') this.sendHistory(ws, room, att.seat);
      return;
    }
    if (!result.changed) return;
    if (result.rematchReady) await this.startRematch(room, now);
    await this.save(room);
    this.broadcast(room, result.ply);
  }

  private async hello(ws: WebSocket, room: Room, msg: Extract<ClientMessage, { type: 'hello' }>) {
    const account = await verifyIdToken(msg.idToken, this.env.FIREBASE_PROJECT_ID);
    const joined = room.join(msg.token, account?.name ?? msg.name, account?.uid ?? null, Date.now());
    ws.serializeAttachment({ ready: true, seat: joined.seat } satisfies Attachment);
    send(ws, { type: 'welcome', seat: joined.seat, token: joined.token });
    this.sendHistory(ws, room, joined.seat);
    if (room.checkFlag(Date.now()) || joined.changed) await this.save(room);
    // Everyone learns that this player is here (and their name, if they just took a seat).
    this.broadcast(room);
  }

  async webSocketClose(ws: WebSocket) {
    ws.serializeAttachment({ ready: false, seat: null } satisfies Attachment);
    const room = await this.load();
    if (room) this.broadcast(room);
  }

  async webSocketError(ws: WebSocket) {
    await this.webSocketClose(ws);
  }

  async alarm() {
    const room = await this.load();
    // No game here: this object was a rate-limit counter whose window has passed.
    if (!room) return this.ctx.storage.deleteAll();
    const now = Date.now();
    if (room.checkFlag(now)) {
      await this.save(room);
      this.broadcast(room);
      return;
    }
    if (room.nextFlagTime() === null && now >= room.record.updatedAt + KEEP_IDLE_GAMES_MS) {
      for (const ws of this.ctx.getWebSockets()) ws.close(1000, 'Game deleted');
      await this.ctx.storage.deleteAll();
      this.room = null;
      this.loading = null;
      return;
    }
    await this.save(room); // sets the next alarm
  }

  /** Both players asked for a rematch: start the next game in a new room with colours swapped. */
  private async startRematch(room: Room, now: number) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const id = newGameId();
      const next = Room.create(room.rematchOptions(id, randomSeed(), now));
      const stub = this.env.GAME_ROOM.get(this.env.GAME_ROOM.idFromName(id));
      if (await stub.createRematch(next.record)) {
        room.record.rematch.nextId = id;
        return;
      }
    }
  }

  /** True when this connection has sent too many messages lately. */
  private flooding(ws: WebSocket): boolean {
    const now = Date.now();
    const r = this.rates.get(ws);
    if (!r || now - r.since > 10_000) {
      this.rates.set(ws, { since: now, count: 1 });
      return false;
    }
    r.count++;
    return r.count > MAX_MESSAGES_PER_10S;
  }

  private sendHistory(ws: WebSocket, room: Room, seat: Color | null) {
    for (const part of room.historyFor(seat)) send(ws, { type: 'history', ...part });
  }

  /** Tell every connection the game changed, with the new history entry as each of them may see it. */
  private broadcast(room: Room, ply?: number) {
    const game = room.publicGame(this.connectedSeats());
    const serverNow = Date.now();
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as Attachment | null;
      if (!att?.ready) continue;
      send(ws, {
        type: 'update',
        game,
        serverNow,
        ...(ply !== undefined ? { entry: { ply, value: room.entryFor(ply, att.seat) } } : {}),
      });
    }
  }

  private connectedSeats(): Record<Color, boolean> {
    const seats = { w: false, b: false };
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as Attachment | null;
      if (att?.ready && att.seat) seats[att.seat] = true;
    }
    return seats;
  }
}

function send(ws: WebSocket, msg: ServerMessage) {
  try {
    ws.send(JSON.stringify(msg));
  } catch {
    // The socket closed in the meantime; it will reconnect and get the full game again.
  }
}
