/**
 * Keeps the 3D pieces in step with the game. The game state is always the truth: each new state
 * either plays as an animation (when it is the previous state plus one move) or the scene jumps
 * straight to it (undo, new game, reconnect, animations off).
 *
 * No React and no WebGL here, so it is tested in plain Node (test/runner.test.ts).
 */
import { Vector3, type Object3D } from 'three';
import { applyChessMove, STANDARD_RULES, type Board, type ChessMove, type ChessState } from '@rook-and-roll/engine';
import { squareToWorld } from './coords';
import { planMove, type AnimStep } from './plan';
import { emptyQueue, enqueue, next, speedFor, type QueueState } from './queue';
import type { Anim, PieceModel, PieceSet } from './sets/types';
import { parallel } from './sets/warriors/tween';

const world = (s: number) => {
  const { x, z } = squareToWorld(s);
  return new Vector3(x, 0, z);
};

/** Same pieces (by id and kind) on the same squares. */
function sameBoard(a: Board, b: Board): boolean {
  return a.every((p, i) => (p?.id ?? null) === (b[i]?.id ?? null) && (p?.kind ?? null) === (b[i]?.kind ?? null));
}

/**
 * Is `state` exactly `prev` plus `move`? After an undo or a reconnect that skips moves, `move` is
 * some other move (often one that can't even be played from `prev`), and the scene must jump.
 */
function isNextMove(prev: ChessState, move: ChessMove, state: ChessState): boolean {
  const mover = prev.board[move.from];
  if (!mover || mover.color !== move.color || prev.turn !== move.color) return false;
  try {
    return sameBoard(applyChessMove(prev, move, STANDARD_RULES).board, state.board);
  } catch {
    return false;
  }
}

interface Job {
  plan: AnimStep[][];
  /** The board this job ends on, to line every model up with afterwards. */
  board: Board;
}

export class SceneRunner {
  /** Piece models by piece id. */
  readonly models = new Map<string, PieceModel>();
  private state: ChessState | null = null;
  private queue: QueueState = emptyQueue();
  private jobs: Job[] = [];
  private phase = 0;
  private running: Anim | null = null;

  constructor(
    private readonly group: Object3D,
    private set: PieceSet,
  ) {}

  get busy(): boolean {
    return this.queue.playing !== null;
  }

  /** Show a new game state. `move` is the move that led to it, if any. */
  show(state: ChessState, move: ChessMove | null, animate: boolean): void {
    const prev = this.state;
    this.state = state;
    if (prev && sameBoard(prev.board, state.board)) return;
    if (!prev || !move || !animate || !isNextMove(prev, move, state)) {
      this.snap(state.board);
      return;
    }
    const job = { plan: planMove(prev.board, move, state.board), board: state.board };
    this.jobs.push(job);
    this.queue = enqueue(this.queue, job.plan);
  }

  /** Advance animations by `dt` seconds. Returns true while anything is still playing. */
  tick(dt: number, fast: boolean): boolean {
    const scaled = dt * speedFor(this.queue, fast);
    while (this.queue.playing) {
      const plan = this.queue.playing;
      if (!this.running) {
        if (this.phase >= plan.length) {
          this.align(this.jobs.shift()!.board);
          this.queue = next(this.queue);
          this.phase = 0;
          continue;
        }
        this.running = parallel(...plan[this.phase].map((s) => this.animate(s)));
      }
      if (!this.running.update(scaled)) return true;
      this.running = null;
      this.phase++;
    }
    return false;
  }

  /** The id of the piece a mesh belongs to, or null. */
  idOf(object: Object3D | null): string | null {
    for (let o = object; o; o = o.parent) if (typeof o.userData.pieceId === 'string') return o.userData.pieceId;
    return null;
  }

  /** Swap the piece set (rebuilds every model). */
  useSet(set: PieceSet): void {
    if (set === this.set) return;
    this.set = set;
    for (const m of this.models.values()) this.group.remove(m.root);
    this.models.clear();
    if (this.state) this.snap(this.state.board);
  }

  /** Drop all animations and line the scene up with a board at once. */
  private snap(board: Board): void {
    this.running?.finish();
    this.running = null;
    this.queue = emptyQueue();
    this.jobs = [];
    this.phase = 0;
    this.align(board);
  }

  private model(id: string): PieceModel | undefined {
    return this.models.get(id);
  }

  private animate(step: AnimStep): Anim {
    const noop: Anim = { update: () => true, finish: () => {} };
    const m = this.model(step.id);
    if (!m) return noop;
    switch (step.kind) {
      case 'move':
        return this.set.move(m, world(step.from), world(step.to), !!step.leap);
      case 'attack':
        return this.set.attack(m, world(step.from), world(step.target), step.ranged, this.group);
      case 'die':
        return this.set.die(m, this.group);
      case 'promote': {
        const into = this.build(step.id, step.into, m.color);
        into.root.position.copy(m.root.position);
        into.root.visible = false;
        const swap = this.set.promote(m, into);
        // The old model leaves the scene when the swap is done.
        return {
          update: (dt) => swap.update(dt) && (this.group.remove(m.root), true),
          finish: () => {
            swap.finish();
            this.group.remove(m.root);
          },
        };
      }
    }
  }

  private build(id: string, kind: PieceModel['kind'], color: PieceModel['color']): PieceModel {
    const m = this.set.build(kind, color);
    m.root.userData.pieceId = id;
    this.models.set(id, m);
    this.group.add(m.root);
    return m;
  }

  /** Every piece on its square, standing and visible; models for captured pieces removed. */
  private align(board: Board): void {
    const alive = new Set<string>();
    board.forEach((p, square) => {
      if (!p) return;
      alive.add(p.id);
      let m = this.model(p.id);
      if (m && (m.kind !== p.kind || m.color !== p.color)) {
        this.group.remove(m.root);
        m = undefined;
      }
      m ??= this.build(p.id, p.kind, p.color);
      if (m.root.parent !== this.group) this.group.add(m.root);
      m.root.position.copy(world(square));
      m.root.rotation.set(0, m.root.userData.facing as number, 0);
      m.root.scale.setScalar(1);
      m.root.visible = true;
    });
    for (const [id, m] of this.models) {
      if (alive.has(id)) continue;
      this.group.remove(m.root);
      this.models.delete(id);
    }
    // Anything else (a stray arrow or puff from a cut-off animation) goes too.
    for (const child of [...this.group.children]) if (this.idOf(child) === null) this.group.remove(child);
  }
}
