/**
 * What a piece set is. A set builds the 3D model of each piece and animates it; the board decides
 * when. A set made from glTF files later implements the same interface. See docs/piece-sets.md.
 */
import type { Group, Object3D, Vector3 } from 'three';
import type { Color, Kind } from '@rook-and-roll/engine';

export interface PieceModel {
  /** Stands on the board: its origin is the middle of the piece's base, and it faces the enemy. */
  root: Group;
  /** Named parts the animations move, e.g. `arm`, `bow`, `barrel`. Every model has `body`. */
  parts: Record<string, Object3D>;
  kind: Kind;
  color: Color;
}

/** One running animation. The board calls `update` every frame until it returns true. */
export interface Anim {
  /** Advance by `dt` seconds. Returns true when finished. */
  update(dt: number): boolean;
  /** Jump to the end state at once (for skipping and snapping). */
  finish(): void;
}

export interface PieceSet {
  id: string;
  name: string;
  build(kind: Kind, color: Color): PieceModel;
  /** Walk (or leap, for knights) from one point to another. Ends standing on `to`, facing the enemy. */
  move(piece: PieceModel, from: Vector3, to: Vector3, leap: boolean): Anim;
  /** Strike at `target` and end back on `from`. Ranged attacks add their missile to `scene` and remove it. */
  attack(piece: PieceModel, from: Vector3, target: Vector3, ranged: boolean, scene: Object3D): Anim;
  /** Fall over and vanish. Ends with `piece.root.visible = false`; any effects are removed from `scene`. */
  die(piece: PieceModel, scene: Object3D): Anim;
  /** Turn a pawn into its new piece, which stands hidden on the same square. Ends with only `into` visible. */
  promote(piece: PieceModel, into: PieceModel): Anim;
}
