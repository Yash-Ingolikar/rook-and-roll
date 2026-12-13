/**
 * "Play" choices before a game: two people on this device, against the bot, or online with a
 * friend; the time control; the bot's difficulty; and (bot and online) which army you take.
 * Remembers the last choices.
 */
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { BOT_LEVELS, botLevelById, DEFAULT_BOT_LEVEL } from '@rook-and-roll/bot';
import { TIME_CONTROL_PRESETS, type Color } from '@rook-and-roll/engine';
import { getVariant } from '@rook-and-roll/variants';
import { useAuth } from '../auth';
import { createOnlineGame } from '../online/api';
import { useSettings, type PlayPlace } from '../settings';
import { Dialog } from './Dialog';
import { Button } from './game/ui';

type ColorChoice = 'w' | 'b' | 'random';

/**
 * Where a game on this device lives. The settings go in the address so a reload keeps them:
 * `/play/uno?tc=3%2B2&bot=hard&you=b` is UNO Chess, 3+2, against the Hard bot, you playing Black.
 */
export function localGamePath(variantId: string, timeControl: string, bot?: { level: string; you: Color }) {
  const query = new URLSearchParams();
  if (timeControl !== 'none') query.set('tc', timeControl);
  if (bot) {
    query.set('bot', bot.level);
    query.set('you', bot.you);
  }
  const q = query.toString();
  return q ? `/play/${variantId}?${q}` : `/play/${variantId}`;
}

export function PlayDialog({ variantId, open, onClose }: { variantId: string; open: boolean; onClose(): void }) {
  const settings = useSettings();
  const displayName = useAuth((s) => s.displayName);
  const navigate = useNavigate();
  const [place, setPlace] = useState<PlayPlace>(settings.lastPlace);
  const [timeControl, setTimeControl] = useState(settings.lastTimeControl);
  const [color, setColor] = useState<ColorChoice>(settings.lastColor);
  const [botLevel, setBotLevel] = useState(botLevelById(settings.lastBotLevel)?.id ?? DEFAULT_BOT_LEVEL);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const variant = getVariant(variantId);

  useEffect(() => {
    if (open) setError(null);
  }, [open]);

  const start = async () => {
    settings.setLastPlay({ place, timeControl, color, botLevel });
    if (place !== 'online') {
      onClose();
      const you: Color = color === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : color;
      const bot = place === 'bot' ? { level: botLevel, you } : undefined;
      // A fresh navigation key restarts the game even when the address is the same.
      navigate(localGamePath(variantId, timeControl, bot), { state: { fresh: Date.now() } });
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const game = await createOnlineGame({
        variant: variantId,
        timeControl: timeControl === 'none' ? null : (timeControl as (typeof TIME_CONTROL_PRESETS)[number]['id']),
        color,
        name: displayName,
      });
      onClose();
      navigate(`/game/${game.id}`);
    } catch (e) {
      setError(`Could not start an online game. ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Play ${variant?.meta.name ?? ''}`}
      width="34rem"
      footer={
        <>
          <Button variant="light" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={start} disabled={busy}>
            {busy ? 'Starting…' : place === 'online' ? 'Create invite link' : 'Start game'}
          </Button>
        </>
      }
    >
      <div className="space-y-6">
        <Group label="Opponent" columns={3}>
          <Choice selected={place === 'bot'} onClick={() => setPlace('bot')} title="The bot" text="Play the computer, at the level you pick." />
          <Choice selected={place === 'local'} onClick={() => setPlace('local')} title="This device" text="Two players take turns on one screen." />
          <Choice selected={place === 'online'} onClick={() => setPlace('online')} title="Online with a friend" text="Send a link. Each plays on their own device." />
        </Group>

        {place === 'bot' && (
          <>
            <Group label="Bot level" wrap>
              {BOT_LEVELS.map((l) => (
                <Chip key={l.id} selected={botLevel === l.id} onClick={() => setBotLevel(l.id)}>
                  {l.name}
                </Chip>
              ))}
            </Group>
            <p className="-mt-3 text-sm text-stone-500">{botLevelById(botLevel)?.blurb}</p>
          </>
        )}

        <Group label="Clock" wrap>
          <Chip selected={timeControl === 'none'} onClick={() => setTimeControl('none')}>
            No clock
          </Chip>
          {TIME_CONTROL_PRESETS.map((p) => (
            <Chip key={p.id} selected={timeControl === p.id} onClick={() => setTimeControl(p.id)} sub={p.name}>
              {p.id}
            </Chip>
          ))}
        </Group>
        <p className="-mt-3 text-sm text-stone-500">
          3+2 means 3 minutes each, plus 2 seconds after every turn. Run out of time and you lose.
        </p>

        {place !== 'local' && (
          <Group label="You play" wrap>
            <Chip selected={color === 'w'} onClick={() => setColor('w')}>
              White
            </Chip>
            <Chip selected={color === 'random'} onClick={() => setColor('random')}>
              Random
            </Chip>
            <Chip selected={color === 'b'} onClick={() => setColor('b')}>
              Black
            </Chip>
          </Group>
        )}
        {place === 'online' && (
          <p className="text-sm text-stone-500">
            You play as <span className="font-semibold text-stone-700">{displayName}</span>. Change your name with the person button at the top.
          </p>
        )}
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
      </div>
    </Dialog>
  );
}

export function Group({ label, wrap, columns = 2, children }: { label: string; wrap?: boolean; columns?: 2 | 3; children: React.ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-bold uppercase tracking-wide text-stone-500">{label}</legend>
      <div className={wrap ? 'flex flex-wrap gap-2' : `grid gap-2 ${columns === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>{children}</div>
    </fieldset>
  );
}

function Choice({ selected, onClick, title, text }: { selected: boolean; onClick(): void; title: string; text: string }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`rounded-xl border-2 px-4 py-3 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-800 ${
        selected ? 'border-stone-900 bg-white shadow-sm' : 'border-stone-200 bg-white/60 hover:border-stone-400'
      }`}
    >
      <span className="block font-bold text-stone-900">{title}</span>
      <span className="block text-sm text-stone-600">{text}</span>
    </button>
  );
}

export function Chip({ selected, onClick, sub, children }: { selected: boolean; onClick(): void; sub?: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`min-w-[4.5rem] rounded-xl border-2 px-3 py-2 text-center transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-800 ${
        selected ? 'border-stone-900 bg-stone-900 text-white' : 'border-stone-200 bg-white text-stone-800 hover:border-stone-400'
      }`}
    >
      <span className="block font-bold tabular-nums">{children}</span>
      {sub && <span className={`block text-xs ${selected ? 'text-white/70' : 'text-stone-500'}`}>{sub}</span>}
    </button>
  );
}
