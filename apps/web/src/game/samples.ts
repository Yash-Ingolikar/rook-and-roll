/**
 * Recorded sound effects (short MP3 files), played through the same Web Audio context as the made-up
 * sounds in `sounds.ts`. A piece set lists its files; they are fetched and decoded once, in the
 * background, so a scene never waits for audio. Like every sound, they only play while sound is on
 * in Settings.
 */
import { useSettings } from '../settings';
import { audioContext } from './sounds';

const buffers = new Map<string, AudioBuffer>();
const loading = new Map<string, Promise<void>>();
const playing = new Set<() => void>();

/** Fetch and decode `files` (name → URL). Files that fail are skipped: the scene just stays quiet. */
export function loadSamples(files: Record<string, string>): Promise<void> {
  const a = audioContext();
  if (!a || typeof fetch === 'undefined') return Promise.resolve();
  const jobs = Object.entries(files).map(([name, url]) => {
    if (!loading.has(name)) {
      loading.set(
        name,
        fetch(url)
          .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${url}: ${r.status}`))))
          .then((data) => a.decodeAudioData(data))
          .then((buffer) => void buffers.set(name, buffer))
          .catch(() => void loading.delete(name)),
      );
    }
    return loading.get(name);
  });
  return Promise.all(jobs).then(() => {});
}

/** Play a loaded sample once (or on a loop until stopped). Returns its stop function. */
export function playSample(name: string, { loop = false, volume = 1 }: { loop?: boolean; volume?: number } = {}): () => void {
  const buffer = buffers.get(name);
  if (!buffer || !useSettings.getState().sound) return () => {};
  const a = audioContext();
  if (!a) return () => {};
  const src = a.createBufferSource();
  src.buffer = buffer;
  src.loop = loop;
  const gain = a.createGain();
  gain.gain.value = volume;
  src.connect(gain).connect(a.destination);
  src.start();
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    playing.delete(stop);
    // A short fade, so a footstep loop cut mid-step doesn't click.
    const t = a.currentTime;
    gain.gain.setValueAtTime(gain.gain.value, t);
    gain.gain.linearRampToValueAtTime(0, t + 0.06);
    src.stop(t + 0.07);
  };
  playing.add(stop);
  src.onended = () => {
    stopped = true;
    playing.delete(stop);
  };
  return stop;
}

/** Stop every sample that is still playing (the board is leaving the page). */
export function stopSamples(): void {
  for (const stop of [...playing]) stop();
}
