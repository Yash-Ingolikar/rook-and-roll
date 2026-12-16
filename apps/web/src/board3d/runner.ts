/**
 * Keeps the 3D pieces in step with the game. The game state is always the truth: each new state
 * either plays as an animation (when it is the previous state plus one move) or the scene jumps
 * straight to it (undo, new game, reconnect, animations off).
 *
 * No React and no WebGL here, so it is tested in plain Node (test/runner.test.ts).
 */
import { Vector3, type Object3D } from 'three';
import { applyChessMove, chessStatus, inCheck, STANDARD_RULES, type Board, type ChessMove, type ChessState, type Color } from '@rook-and-roll/engine';
import { squareToWorld } from './coords';
import { planMove, type AnimStep } from './plan';
import { emptyQueue, enqueue, next, sceneSpeed, speedFor, type QueueState } from './queue';
import type { Anim, Mood, PieceModel, PieceSet, Stage } from './sets/types';
import type { SoundName } from '../game/sounds';
import { parallel, sequence, tween } from './sets/warriors/tween';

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

/** How each King feels in a position: yields when checkmated, afraid in check, calm otherwise. */
export function moods(state: ChessState): Record<Color, Mood> {
  let mated: Color | null = null;
  try {
    const st = chessStatus(state);
    if (st.kind === 'checkmate') mated = state.turn;
  } catch {
    /* a position the engine can't judge (tests): treat as calm */
  }
  const of = (c: Color): Mood => (mated === c ? 'yield' : safeInCheck(state, c) ? 'fear' : 'calm');
  return { w: of('w'), b: of('b') };
}
function safeInCheck(state: ChessState, c: Color): boolean {
  try {
    return inCheck(state, c);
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
  private readonly stage: Stage;
  /** Where the current scene is happening (for the cinematic camera), or null. */
  focus: Vector3 | null = null;
  /** Cinematic captures: fights play in full and slower (the camera closes in on them). */
  get cinematic(): boolean {
    return !this.stage.quick;
  }
  set cinematic(on: boolean) {
    this.stage.quick = !on;
  }

  constructor(
    private readonly group: Object3D,
    private set: PieceSet,
    sound: (name: SoundName) => void = () => {},
    sample: Stage['sample'] = () => () => {},
  ) {
    this.stage = { scene: group, sound: (n) => sound(n), sample: (n, o) => sample(n, o), quick: true };
    this.set.prepare?.(this.stage);
  }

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
      this.poseKings(state);
      return;
    }
    const plan = planMove(prev.board, move, state.board);
    if (this.stage.quick) quicken(plan);
    // Kings react once the move has played: fear in check, yield at checkmate, calm again after.
    const before = moods(prev);
    const after = moods(state);
    const reacts = (['w', 'b'] as Color[]).flatMap((c) => {
      if (before[c] === after[c]) return [];
      const king = state.board.find((p) => p?.kind === 'k' && p.color === c);
      return king ? [{ kind: 'react' as const, id: king.id, mood: after[c] }] : [];
    });
    if (reacts.length) plan.push(reacts);
    const job = { plan, board: state.board };
    this.jobs.push(job);
    this.queue = enqueue(this.queue, job.plan);
  }

  /** Advance the pieces' own clips and the effects, with or without a scene playing. */
  ambient(dt: number): void {
    for (const m of this.models.values()) m.tick?.(dt);
    this.set.tick?.(dt);
  }

  /** Is anything still moving on its own (effects settling)? */
  get settling(): boolean {
    return this.group.children.some((c) => c.userData.fx);
  }

  /** Advance animations by `dt` seconds. Returns true while anything is still playing. */
  tick(dt: number, fast: boolean): boolean {
    const phase = this.queue.playing?.[this.phase];
    const capture = !!phase?.some((s) => s.kind === 'attack' || s.kind === 'die');
    const scaled = dt * speedFor(this.queue, fast) * sceneSpeed(capture, this.cinematic);
    this.ambient(scaled);
    while (this.queue.playing) {
      const plan = this.queue.playing;
      if (!this.running) {
        if (this.phase >= plan.length) {
          this.align(this.jobs.shift()!.board);
          this.queue = next(this.queue);
          this.phase = 0;
          this.focus = null;
          continue;
        }
        this.focus = this.focusOf(plan[this.phase]);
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
    for (const m of this.models.values()) this.drop(m);
    this.models.clear();
    this.set.reset?.();
    this.set.prepare?.(this.stage);
    if (this.state) this.snap(this.state.board);
  }

  /** The middle of a phase's action: attacker and target, or the piece that moves. */
  private focusOf(phase: AnimStep[]): Vector3 | null {
    for (const s of phase) {
      if (s.kind === 'attack') return world(s.from).lerp(world(s.target), 0.5);
      if (s.kind === 'die' || s.kind === 'react' || s.kind === 'promote') {
        const m = this.model(s.id);
        if (m) return m.root.position.clone();
      }
    }
    return null;
  }

  /** Put each King in the pose his position calls for, without animating. */
  private poseKings(state: ChessState): void {
    if (!this.set.pose) return;
    const mood = moods(state);
    for (const p of state.board) if (p?.kind === 'k') {
      const m = this.model(p.id);
      if (m) this.set.pose(m, mood[p.color]);
    }
  }

  /** Drop all animations and line the scene up with a board at once. */
  private snap(board: Board): void {
    this.running?.finish();
    this.running = null;
    this.focus = null;
    this.set.reset?.();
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
      case 'move': {
        const go = () => this.set.move(m, world(step.from), world(step.to), !!step.leap, this.stage);
        return step.delay ? sequence(() => tween(step.delay!, () => {}), go) : go();
      }
      case 'attack':
        return this.set.attack(m, world(step.from), world(step.target), step.ranged, this.stage, this.model(step.victimId));
      case 'die':
        return this.set.die(m, this.stage);
      case 'react':
        return this.set.react?.(m, step.mood, this.stage) ?? noop;
      case 'promote': {
        const into = this.build(step.id, step.into, m.color);
        into.root.position.copy(m.root.position);
        into.root.visible = false;
        const swap = this.set.promote(m, into, this.stage);
        // The old model leaves the scene when the swap is done.
        return {
          update: (dt) => swap.update(dt) && (this.drop(m), true),
          finish: () => {
            swap.finish();
            this.drop(m);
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
        this.drop(m);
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
      this.drop(m);
      this.models.delete(id);
    }
    // Anything else goes too, except effects that are still settling (the set removes those).
    for (const child of [...this.group.children]) if (this.idOf(child) === null && !child.userData.fx && !child.userData.keep) this.group.remove(child);
  }

  private drop(m: PieceModel): void {
    this.group.remove(m.root);
    m.dispose?.();
  }
}

/**
 * Quick captures: the winner steps onto the square while the loser is still going down, instead of
 * waiting for the whole death to finish.
 */
export function quicken(plan: AnimStep[][]): void {
  for (let i = 0; i + 1 < plan.length; i++) {
    const [die] = plan[i];
    const [move] = plan[i + 1];
    if (plan[i].length === 1 && die.kind === 'die' && plan[i + 1].length === 1 && move.kind === 'move') {
      plan[i] = [die, { ...move, delay: QUICK_STEP_IN }];
      plan.splice(i + 1, 1);
    }
  }
}

/** Seconds into the death before the winner steps forward. */
const QUICK_STEP_IN = 0.6;
