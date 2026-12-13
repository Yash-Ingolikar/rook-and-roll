/**
 * The bot's Web Worker: thinks on its own thread, so the board, clocks and animations stay smooth
 * while the bot searches. One question at a time; the page ends the worker to cancel a search.
 */
import type { ThinkRequest } from './protocol';
import { answer } from './think';

// The worker's global scope (typed loosely: the web app compiles with the DOM library, not WebWorker).
const scope = self as unknown as { onmessage: ((e: MessageEvent<ThinkRequest>) => void) | null; postMessage(m: unknown): void };

scope.onmessage = (e) => scope.postMessage(answer(e.data));
