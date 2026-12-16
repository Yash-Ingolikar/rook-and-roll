/**
 * What a piece set is. A set builds the 3D model of each piece and animates it; the board decides
 * when. See docs/piece-sets.md.
 */
import type { Group, Object3D, Vector3 } from 'three';
import type { Color, Kind } from '@rook-and-roll/engine';
import type { SoundName } from '../../game/sounds';

export interface PieceModel {
  /** Stands on the board: its origin is the middle of the piece's base, and it faces the enemy. */
  root: Group;
  /** Named parts the animations move, e.g. `bow`, `barrel`. */
  parts: Record<string, Object3D>;
  kind: Kind;
  color: Color;
  /** Advance the model's own animation (skeleton clips) by `dt` seconds. Called every frame. */
  tick?(dt: number): void;
  /** Free GPU memory when the model leaves the board. */
  dispose?(): void;
}

/** One running animation. The board calls `update` every frame until it returns true. */
export interface Anim {
  /** Advance by `dt` seconds. Returns true when finished. */
  update(dt: number): boolean;
  /** Jump to the end state at once (for skipping and snapping). */
  finish(): void;
}

/** How a King feels about the position. */
export type Mood = 'calm' | 'fear' | 'yield';

/** What a set may use from the board while it animates. */
export interface Stage {
  /** Where effects (arrows, smoke, flying debris) go. They must be marked `userData.fx = true`. */
  scene: Object3D;
  /** Play a sound now (respects the player's sound setting). */
  sound(name: SoundName): void;
  /**
   * Play one of the set's recorded sounds (see `PieceSet.sounds`), once or on a loop. Returns a
   * function that stops it. Does nothing while sound is off or the file has not loaded yet.
   */
  sample(name: string, options?: { loop?: boolean; volume?: number }): () => void;
  /** Quick captures (the default): deaths play their short version. Off with Cinematic captures. */
  quick?: boolean;
}

export interface PieceSet {
  id: string;
  name: string;
  /** The set's recorded sounds for `Stage.sample`: name → file URL. Loaded in the background. */
  sounds?(): Record<string, string>;
  /** Download what the set needs (model files). Resolves when `build` can be called. */
  load?(options?: { lite?: boolean }): Promise<void>;
  build(kind: Kind, color: Color): PieceModel;
  /** Walk (gallop, roll) from where the piece stands to `to`. Ends standing on `to`, facing the enemy. */
  move(piece: PieceModel, from: Vector3, to: Vector3, leap: boolean, stage: Stage): Anim;
  /**
   * Strike at `target`. Melee fighters close in and may end short of `from`; the move step that
   * follows walks them on from wherever they stand. Ranged attackers shoot from where they are.
   */
  attack(piece: PieceModel, from: Vector3, target: Vector3, ranged: boolean, stage: Stage, victim?: PieceModel): Anim;
  /** Die and vanish. Ends with `piece.root.visible = false`. */
  die(piece: PieceModel, stage: Stage, killer?: PieceModel): Anim;
  /** Turn a pawn into its new piece, which stands hidden on the same square. Ends with only `into` visible. */
  promote(piece: PieceModel, into: PieceModel, stage: Stage): Anim;
  /** A King reacts to check (fear), checkmate (yield) or safety again (calm). */
  react?(piece: PieceModel, mood: Mood, stage: Stage): Anim;
  /** Put a King straight into a mood's pose without animating (after undo, reconnect...). */
  pose?(piece: PieceModel, mood: Mood): void;
  /** Advance effects (particles, debris) by `dt`. Called every frame. */
  tick?(dt: number): void;
  /** Drop every running effect (the scene is jumping to a new position). */
  reset?(): void;
  /** Called when a board starts using the set: put anything permanent (lights) in the stage. */
  prepare?(stage: Stage): void;
  /** One of each effect, for the board to warm the renderer up with before the first capture. */
  samples?(): Object3D[];
}
