/**
 * The two ways into a game:
 * - /play/:variant?tc=3+2   a game on this device (the time control is optional);
 *   add &bot=hard&you=b to play the bot (here: the Hard bot, you playing Black);
 * - /game/:id               an online game, from "Online with a friend" or a friend's link.
 */
import { useEffect } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { botLevelById, type BotLevelId } from '@rook-and-roll/bot';
import { opposite, type AnyVariant, type Color } from '@rook-and-roll/engine';
import { getVariant } from '@rook-and-roll/variants';
import { useLocalGame } from '../game/useLocalGame';
import { useOnlineConnection, useOnlineGame, type OnlineConnection } from '../online/useOnlineGame';
import { GAME_PAGES } from './registry';
import { NotFound } from './NotFound';

export function LocalGameRoute() {
  const { variant: id = '' } = useParams();
  const location = useLocation();
  const variant = getVariant(id);
  const Page = GAME_PAGES[id];
  if (!variant || !Page) return <NotFound />;
  const query = new URLSearchParams(location.search);
  const tc = query.get('tc');
  // Against the bot when the address names a known level; you play White unless it says you=b.
  const level = botLevelById(query.get('bot'))?.id;
  const you: Color = query.get('you') === 'b' ? 'b' : 'w';
  const bot = level ? { seat: opposite(you), level } : null;
  // A new navigation (New game in the Play dialog) gets a new key, which starts a fresh game.
  return <LocalGame key={location.key} variant={variant} timeControl={tc} bot={bot} />;
}

function LocalGame({
  variant,
  timeControl,
  bot,
}: {
  variant: AnyVariant;
  timeControl: string | null;
  bot: { seat: Color; level: BotLevelId } | null;
}) {
  const game = useLocalGame(variant, { timeControl, bot });
  const Page = GAME_PAGES[variant.meta.id];
  return <Page game={game} />;
}

export function OnlineGameRoute() {
  const { id = '' } = useParams();
  // One connection per game id; a rematch is a new id, so a new connection.
  return <OnlineGame key={id} id={id} />;
}

function OnlineGame({ id }: { id: string }) {
  const conn = useOnlineConnection(id);
  const navigate = useNavigate();
  const nextId = conn.game?.rematch.nextId;

  // Both asked for a rematch: go to the new game (same seat tokens, colours swapped).
  useEffect(() => {
    if (!nextId) return;
    const token = localStorage.getItem(`rook-and-roll-seat:${id}`);
    if (token) localStorage.setItem(`rook-and-roll-seat:${nextId}`, token);
    const t = setTimeout(() => navigate(`/game/${nextId}`), 900);
    return () => clearTimeout(t);
  }, [nextId, id, navigate]);

  if (conn.missing) return <Missing />;
  if (!conn.game || conn.history.length === 0) return <Loading connection={conn.connection} />;
  const variant = getVariant(conn.game.variant);
  if (!variant || !GAME_PAGES[variant.meta.id]) return <Missing />;
  return <OnlinePage variant={variant} conn={conn} />;
}

function OnlinePage({ variant, conn }: { variant: AnyVariant; conn: OnlineConnection }) {
  const game = useOnlineGame(variant, conn);
  const Page = GAME_PAGES[variant.meta.id];
  return <Page game={game} />;
}

function Loading({ connection }: { connection: string }) {
  return (
    <div className="grid min-h-[60vh] place-items-center px-4 text-center">
      <div>
        <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-stone-300 border-t-stone-800" />
        <p className="font-semibold text-stone-700">{connection === 'reconnecting' ? 'Still trying to reach the game…' : 'Joining the game…'}</p>
      </div>
    </div>
  );
}

function Missing() {
  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center">
      <h1 className="text-3xl font-black text-stone-900">This game doesn't exist</h1>
      <p className="mt-3 text-stone-600">The link may be wrong, or the game is more than a month old and was cleared away.</p>
      <Link to="/" className="mt-6 inline-block rounded-lg bg-stone-800 px-4 py-2 font-semibold text-white">
        Pick a variant
      </Link>
    </div>
  );
}
