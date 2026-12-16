/**
 * Sound effects, made in the browser with the Web Audio API. Nothing is downloaded and there are no
 * audio files to license. Sounds only play when the player has sound turned on in Settings.
 */
import { useEffect, useRef } from 'react';
import type { Board, ChessMove, VariantStatus } from '@rook-and-roll/engine';
import { useSettings } from '../settings';
import type { HistoryEntry } from './controller';

export type SoundName = 'move' | 'capture' | 'check' | 'evolve' | 'end' | 'card' | 'reverse' | 'claim' | 'start' | 'clang' | 'twang' | 'boom'
  | 'whoosh' | 'splash' | 'blast' | 'snap' | 'scream' | 'neigh' | 'shatter' | 'gasp' | 'crown';

let ctx: AudioContext | null = null;

/** Browsers only allow audio after a tap or click; every sound here follows one. */
function audio(): AudioContext | null {
  if (typeof window === 'undefined' || !('AudioContext' in window)) return null;
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** A short burst of filtered noise: the body of a wooden click or a card flick. */
function noise(a: AudioContext, at: number, dur: number, filter: BiquadFilterType, freq: number, gain: number, sweepTo?: number) {
  const buffer = a.createBuffer(1, Math.ceil(a.sampleRate * dur), a.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2;
  const src = a.createBufferSource();
  src.buffer = buffer;
  const f = a.createBiquadFilter();
  f.type = filter;
  f.frequency.setValueAtTime(freq, at);
  if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, at + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(gain, at);
  src.connect(f).connect(g).connect(a.destination);
  src.start(at);
}

/** A plain tone with a quick attack and a smooth fade. */
function tone(a: AudioContext, at: number, freq: number, dur: number, gain: number, type: OscillatorType = 'sine') {
  const o = a.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  const g = a.createGain();
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(gain, at + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(a.destination);
  o.start(at);
  o.stop(at + dur + 0.02);
}

const RECIPES: Record<SoundName, (a: AudioContext, t: number) => void> = {
  // A wooden "tock".
  move: (a, t) => {
    noise(a, t, 0.05, 'bandpass', 1600, 0.9);
    tone(a, t, 190, 0.08, 0.25);
  },
  // Two knocks: the piece lands and the captured one is knocked off.
  capture: (a, t) => {
    noise(a, t, 0.05, 'bandpass', 2300, 1);
    tone(a, t, 150, 0.09, 0.3);
    noise(a, t + 0.06, 0.04, 'bandpass', 1300, 0.6);
  },
  // Two rising notes, clear but not alarming.
  check: (a, t) => {
    tone(a, t, 740, 0.12, 0.18, 'triangle');
    tone(a, t + 0.11, 988, 0.18, 0.18, 'triangle');
  },
  // A quick rising arpeggio with a shimmer on top: the piece levels up.
  evolve: (a, t) => {
    [523, 659, 784, 1047].forEach((f, i) => tone(a, t + i * 0.06, f, 0.22, 0.12));
    tone(a, t + 0.24, 2093, 0.35, 0.05);
  },
  // Online: your opponent has joined and the game is on. Three bright rising notes.
  start: (a, t) => {
    [523, 784, 1047].forEach((f, i) => tone(a, t + i * 0.09, f, 0.25, 0.12, 'triangle'));
  },
  // A soft major chord.
  end: (a, t) => {
    [392, 494, 587, 784].forEach((f) => tone(a, t, f, 0.9, 0.07, 'triangle'));
  },
  // A card flicked off the pile.
  card: (a, t) => noise(a, t, 0.07, 'highpass', 2800, 0.5),
  // A whoosh that sweeps up: the armies swap.
  reverse: (a, t) => noise(a, t, 0.32, 'bandpass', 300, 0.9, 2400),
  // Territory: a flag snaps up and a bright two-note ping says the square is yours.
  claim: (a, t) => {
    noise(a, t, 0.06, 'bandpass', 900, 0.5, 3200);
    tone(a, t + 0.02, 1175, 0.14, 0.1, 'triangle');
    tone(a, t + 0.08, 1568, 0.22, 0.1, 'triangle');
  },
  // 3D Chess fights. Swords meet: a bright metallic ring.
  clang: (a, t) => {
    noise(a, t, 0.05, 'highpass', 3500, 0.7);
    tone(a, t, 1860, 0.25, 0.08, 'triangle');
    tone(a, t, 2490, 0.2, 0.05, 'triangle');
  },
  // A bowstring lets go.
  twang: (a, t) => {
    tone(a, t, 196, 0.22, 0.2, 'sawtooth');
    noise(a, t + 0.02, 0.12, 'bandpass', 1200, 0.4, 3000);
  },
  // A cannon fires: a low thump and a rumble.
  boom: (a, t) => {
    tone(a, t, 70, 0.4, 0.5);
    noise(a, t, 0.45, 'lowpass', 500, 1, 120);
  },
  // A thrown thing flies past.
  whoosh: (a, t) => noise(a, t, 0.25, 'bandpass', 600, 0.5, 1800),
  // A potion bottle breaks: glass tinkle and a soft fizz.
  splash: (a, t) => {
    noise(a, t, 0.08, 'highpass', 4200, 0.6);
    [2637, 3136, 3520].forEach((f, i) => tone(a, t + i * 0.03, f, 0.12, 0.04, 'triangle'));
    noise(a, t + 0.05, 0.5, 'bandpass', 2000, 0.25, 6000);
  },
  // A fireball lands: a crackling burst.
  blast: (a, t) => {
    tone(a, t, 55, 0.5, 0.45);
    noise(a, t, 0.6, 'lowpass', 1400, 1, 90);
    noise(a, t + 0.05, 0.3, 'highpass', 2500, 0.3);
  },
  // Wood cracks: the archer's bow breaks.
  snap: (a, t) => {
    noise(a, t, 0.04, 'bandpass', 2600, 1);
    noise(a, t + 0.03, 0.08, 'bandpass', 900, 0.6);
  },
  // A high falling cry, kept short and not frightening: the queen turns to dust.
  scream: (a, t) => {
    const o = a.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(1100, t);
    o.frequency.exponentialRampToValueAtTime(420, t + 0.7);
    const f = a.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1400;
    const g = a.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.08, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.75);
    o.connect(f).connect(g).connect(a.destination);
    o.start(t);
    o.stop(t + 0.8);
  },
  // The horse whinnies and bolts.
  neigh: (a, t) => {
    const o = a.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(700, t);
    for (let i = 1; i <= 8; i++) o.frequency.linearRampToValueAtTime(i % 2 ? 900 - i * 40 : 620 - i * 30, t + i * 0.06);
    const f = a.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1200;
    const g = a.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.07, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    o.connect(f).connect(g).connect(a.destination);
    o.start(t);
    o.stop(t + 0.6);
  },
  // The cannon breaks apart: a crash and rattling pieces.
  shatter: (a, t) => {
    noise(a, t, 0.35, 'lowpass', 2500, 1, 200);
    [0.08, 0.17, 0.24, 0.33].forEach((d, i) => noise(a, t + d, 0.05, 'bandpass', 1800 - i * 250, 0.4));
  },
  // A sharp breath in: the king sees the danger.
  gasp: (a, t) => noise(a, t, 0.22, 'bandpass', 1500, 0.35, 2600),
  // The crown drops and rolls: a bright ting and small bounces.
  crown: (a, t) => {
    [0, 0.18, 0.31, 0.4].forEach((d, i) => tone(a, t + d, 2350 - i * 60, 0.25 - i * 0.04, 0.09 - i * 0.018, 'triangle'));
  },
};

/** Seconds from the previous sound to this one, when not the usual 0.2: a claim follows the move closely. */
const GAP: Partial<Record<SoundName, number>> = { claim: 0.07 };

/** Plays sounds one after another, if sound is on. */
export function playSounds(names: SoundName[]) {
  if (!useSettings.getState().sound || names.length === 0) return;
  const a = audio();
  if (!a) return;
  let at = a.currentTime + 0.01;
  names.forEach((n, i) => {
    if (i > 0) at += GAP[n] ?? 0.2;
    RECIPES[n](a, at);
  });
}

/**
 * Plays the right sounds as a game goes on: `pick` says which sounds a move makes; the end of the
 * game (by the rules, a resignation or an agreed draw) plays the end chord after it. Undo and New
 * game are silent.
 */
export function useGameSounds<State, Move>(
  history: HistoryEntry<State, Move>[],
  status: VariantStatus,
  pick: (before: State, after: State, move: Move) => SoundName[],
) {
  const length = useRef(history.length);
  const statusKind = useRef(status.kind);
  useEffect(() => {
    const grew = history.length === length.current + 1;
    const ended = status.kind !== 'playing' && statusKind.current === 'playing';
    length.current = history.length;
    statusKind.current = status.kind;
    const sounds: SoundName[] = [];
    if (grew) {
      const entry = history[history.length - 1];
      // The move's own sound first; a check that ends the game is said by the end chord instead.
      const made = pick(history[history.length - 2].state, entry.state, entry.move as Move);
      sounds.push(...(ended ? made.filter((n) => n !== 'check') : made));
    }
    if (ended) sounds.push('end');
    playSounds(sounds);
    // `pick` is a plain function from the page; only new history entries and status changes matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [history, status.kind]);
}

/**
 * The sounds of one chess move: a capture knocks, a plain move tocks; a piece that levels up adds
 * the level-up chime, and a check adds the check notes.
 */
export function chessMoveSounds(before: Board, after: Board, move: ChessMove, check: boolean): SoundName[] {
  const sounds: SoundName[] = [move.captured ? 'capture' : 'move'];
  const id = before[move.from]?.id;
  const now = after.find((p) => p?.id === id);
  if (now && now.level > move.level) sounds.push('evolve');
  if (check) sounds.push('check');
  return sounds;
}

/**
 * 3D Chess. With animations on, the fight scene plays its own sounds (swords, bow, cannon, the
 * victim's fall), so a capture adds nothing here and a plain move still tocks. With animations off
 * a capture sounds like its fight in one go: bow for archers, cannon for cannons, swords for the rest.
 */
export function chess3dMoveSounds(before: Board, after: Board, move: ChessMove, check: boolean, animated = false): SoundName[] {
  const sounds = chessMoveSounds(before, after, move, check);
  if (move.captured) {
    if (animated) sounds.shift();
    else sounds[0] = move.piece === 'b' ? 'twang' : move.piece === 'r' ? 'boom' : 'clang';
  }
  return sounds;
}
