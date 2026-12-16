/**
 * Home page: every variant as a big card, playable ones first.
 */
import { useState } from 'react';
import type { VariantMeta } from '@rook-and-roll/engine';
import { CATALOGUE, type Uno } from '@rook-and-roll/variants';
import { AccountButton } from '../components/AccountDialog';
import { FriendsButton } from '../components/friends/FriendsDialog';
import { PlayDialog } from '../components/PlayDialog';
import { UnoCard } from '../components/uno/UnoCard';

/** Card colour and picture per variant id. A new variant without an entry gets the default look. */
const CARD_STYLE: Record<string, { bg: string; art: () => React.ReactNode }> = {
  evolution: { bg: '#dbeafe', art: EvolutionArt },
  uno: { bg: '#fee2e2', art: UnoArt },
  territory: { bg: '#dcfce7', art: TerritoryArt },
  chess3d: { bg: '#fef3c7', art: Chess3DArt },
};

export function Catalogue() {
  return (
    <div className="mx-auto max-w-5xl px-4 pb-16 pt-4 sm:px-6">
      <div className="flex justify-end gap-1">
        <FriendsButton />
        <AccountButton />
      </div>
      <header className="mb-10 mt-4 text-center">
        <h1 className="text-5xl font-black tracking-tight text-stone-900 sm:text-6xl">Rook &amp; Roll</h1>
        <p className="mt-3 text-lg text-stone-600">Chess, with a twist. Pick a variant and play.</p>
      </header>

      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {CATALOGUE.map((v) => (
          <li key={v.id}>
            <VariantCard meta={v} />
          </li>
        ))}
      </ul>

      <footer className="mt-14 text-center text-sm text-stone-500">
        Play on one screen or online with a friend, with or without a clock. A bot for every variant is on the way.
      </footer>
    </div>
  );
}

function VariantCard({ meta }: { meta: VariantMeta }) {
  const [open, setOpen] = useState(false);
  const style = CARD_STYLE[meta.id] ?? { bg: '#f5f5f4', art: () => null };
  const playable = meta.availability === 'playable';
  const body = (
    <div
      className={`flex h-full flex-col overflow-hidden rounded-2xl border-2 border-stone-900/10 bg-white transition ${
        playable ? 'hover:-translate-y-1 hover:border-stone-900/30 hover:shadow-xl' : 'opacity-60'
      }`}
    >
      <div className="flex h-40 items-center justify-center" style={{ background: style.bg }}>
        {style.art()}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xl font-extrabold text-stone-900">{meta.name}</h2>
          {!playable && (
            <span className="rounded-full bg-stone-200 px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-stone-600">
              Soon
            </span>
          )}
        </div>
        <p className="text-stone-600">{meta.tagline}</p>
      </div>
    </div>
  );
  return playable ? (
    <>
      <button type="button" onClick={() => setOpen(true)} className="block h-full w-full text-left" aria-label={`Play ${meta.name}`}>
        {body}
      </button>
      <PlayDialog variantId={meta.id} open={open} onClose={() => setOpen(false)} />
    </>
  ) : (
    <div className="h-full" aria-disabled="true">
      {body}
    </div>
  );
}

function EvolutionArt() {
  return (
    <svg viewBox="0 0 220 90" className="h-24" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <g key={i} transform={`translate(${10 + i * 70} ${i === 1 ? 5 : 15})`}>
          <rect width="60" height="60" rx="8" fill={i === 0 ? '#eeeed2' : i === 1 ? '#2563eb' : '#9333ea'} opacity={i === 0 ? 1 : 0.8} />
          <image href="/pieces/wp.svg" x="2" y="2" width="56" height="56" />
          {i > 0 && (
            <g>
              <circle cx="52" cy="8" r="10" fill={i === 1 ? '#1d4ed8' : '#7e22ce'} stroke="#fff" strokeWidth="2" />
              <text x="52" y="12.5" textAnchor="middle" fontSize="12" fontWeight="800" fill="#fff">
                {i === 1 ? '2' : 'M'}
              </text>
            </g>
          )}
        </g>
      ))}
    </svg>
  );
}

/** The real cards from the game, fanned out. */
function UnoArt() {
  const fan: { face: Uno.CardKind; color: Uno.CardColor; r: number }[] = [
    { face: '3', color: 'red', r: -18 },
    { face: 'reverse', color: 'blue', r: -6 },
    { face: 'skip', color: 'green', r: 6 },
    { face: '+4', color: 'black', r: 18 },
  ];
  return (
    <div className="relative h-28 w-40" aria-hidden="true">
      {fan.map((c) => (
        <div key={c.face} className="absolute left-1/2 top-2 -ml-8 origin-[50%_140%]" style={{ transform: `rotate(${c.r}deg)` }}>
          <UnoCard face={c.face} color={c.color} className="w-16" label="" />
        </div>
      ))}
    </div>
  );
}

function TerritoryArt() {
  // Same colours as the game: White's squares orange, Black's blue.
  const owned: Record<number, string> = { 9: '#f97316', 10: '#f97316', 15: '#f97316', 16: '#f97316', 13: '#2563eb', 14: '#2563eb', 21: '#2563eb', 26: '#2563eb' };
  return (
    <svg viewBox="0 0 120 120" className="h-28" aria-hidden="true">
      {Array.from({ length: 36 }, (_, i) => {
        const x = (i % 6) * 18 + 6;
        const y = Math.floor(i / 6) * 18 + 6;
        const light = (Math.floor(i / 6) + (i % 6)) % 2 === 0;
        return (
          <g key={i}>
            <rect x={x} y={y} width="18" height="18" fill={light ? '#eeeed2' : '#769656'} />
            {owned[i] && <rect x={x} y={y} width="18" height="18" fill={owned[i]} opacity="0.6" />}
          </g>
        );
      })}
    </svg>
  );
}

/** A still picture of the Warriors, rendered once from the 3D board, so the catalogue never loads three.js. */
function Chess3DArt() {
  return <img src="/cards/chess3d.webp" alt="" className="h-full w-full object-cover" aria-hidden="true" />;
}
