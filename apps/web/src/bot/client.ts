/**
 * Asks the bot for a move. The search runs in a Web Worker (bot.worker.ts); cancelling a question
 * (Undo, New game, leaving the page) ends that worker at once and the next question starts a
 * fresh one, so a long search never holds up the next. Browsers without workers think on the page
 * instead, after a short pause so the last move is drawn first.
 */
import type { ThinkAnswer, ThinkRequest } from './protocol';

export interface ThinkJob {
  answer: Promise<ThinkAnswer>;
  cancel(): void;
}

let worker: Worker | null = null;
let nextId = 1;

function getWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null;
  if (!worker) {
    try {
      worker = new Worker(new URL('./bot.worker.ts', import.meta.url), { type: 'module' });
    } catch {
      return null;
    }
  }
  return worker;
}

export function think(question: Omit<ThinkRequest, 'id'>): ThinkJob {
  const req: ThinkRequest = { ...question, id: nextId++ };
  const w = getWorker();
  if (!w) return thinkOnPage(req);

  let done = false;
  let settle: ((a: ThinkAnswer) => void) | null = null;
  const answer = new Promise<ThinkAnswer>((resolve) => (settle = resolve));
  const finish = (a: ThinkAnswer) => {
    done = true;
    w.removeEventListener('message', onMessage);
    w.removeEventListener('error', onError);
    settle?.(a);
  };
  const onMessage = (e: MessageEvent<ThinkAnswer>) => {
    if (e.data.id === req.id) finish(e.data);
  };
  const onError = (e: ErrorEvent) => {
    // A crashed worker is replaced on the next question.
    if (worker === w) worker = null;
    finish({ id: req.id, ok: false, error: e.message || 'The bot crashed' });
  };
  w.addEventListener('message', onMessage);
  w.addEventListener('error', onError);
  w.postMessage(req);
  return {
    answer,
    cancel() {
      if (done) return;
      done = true;
      w.removeEventListener('message', onMessage);
      w.removeEventListener('error', onError);
      // Stop the search now; the next question gets a new worker.
      if (worker === w) worker = null;
      w.terminate();
    },
  };
}

function thinkOnPage(req: ThinkRequest): ThinkJob {
  let cancelled = false;
  const answer = new Promise<ThinkAnswer>((resolve) => {
    setTimeout(async () => {
      if (cancelled) return;
      const { answer: work } = await import('./think');
      if (!cancelled) resolve(work(req));
    }, 50);
  });
  return { answer, cancel: () => (cancelled = true) };
}
