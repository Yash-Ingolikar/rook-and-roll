/** The work itself, shared by the Web Worker and the no-worker fallback. */
import { chooseMove } from '@rook-and-roll/bot';
import { getVariant } from '@rook-and-roll/variants';
import type { ThinkAnswer, ThinkRequest } from './protocol';

export function answer(req: ThinkRequest): ThinkAnswer {
  try {
    const variant = getVariant(req.variantId);
    if (!variant) throw new Error(`Unknown variant ${req.variantId}`);
    const r = chooseMove(variant, req.view, { level: req.level, timeMs: req.timeMs, seed: req.seed });
    return { id: req.id, ok: true, move: r.move, reason: r.reason, depth: r.depth, nodes: r.nodes };
  } catch (e) {
    return { id: req.id, ok: false, error: (e as Error).message };
  }
}
