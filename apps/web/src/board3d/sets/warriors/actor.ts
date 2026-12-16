/**
 * One Warriors piece on the board: its animated model (a clone of the loaded GLB), recoloured for
 * its side, with an animation mixer and a few helpers to play its clips.
 *
 * Models are made in Blender by `tools/blender/*.py` (see apps/web/public/sets/warriors/CREDITS.md).
 * Every human model faces +Z and is about 1.9 units tall; `SCALE` brings it to board size.
 */
import {
  AnimationMixer,
  Box3,
  Object3D,
  BufferGeometry,
  Color as ThreeColor,
  Group,
  Line,
  LineBasicMaterial,
  LoopOnce,
  LoopRepeat,
  Vector3,
  type AnimationAction,
  type AnimationClip,
  type Bone,
  type Material,
  type Mesh,
  type MeshStandardMaterial,
} from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { Color, Kind } from '@rook-and-roll/engine';
import type { PieceModel } from '../types';

export interface Template {
  scene: Group;
  clips: AnimationClip[];
}

/** Which model file each piece uses. The knight also uses the horse. */
export const FILES: Record<Kind, string> = { p: 'soldier', n: 'knight', b: 'archer', r: 'cannon', q: 'queen', k: 'king' };

/** Model units to board squares. */
const SCALE: Record<Kind, number> = { p: 0.55, n: 0.45, b: 0.55, r: 1.05, q: 0.57, k: 0.6 };

/**
 * Side colours, by material name. Materials not listed keep their own look; textured outfit
 * materials (names starting `MI_`) are darkened for Black so the two armies read apart.
 */
const SIDE: Record<Color, Record<string, number>> = {
  // White: polished silver, white cloth, gold. Black: blackened steel, deep crimson.
  w: {
    accent: 0xe0b440, tabard: 0xf6f2e8, royal: 0xd6a632, steel: 0xe2e6ec, darksteel: 0xaab0b8, bronze: 0xe0b060,
    horse_coat: 0xf2eee6, horse_mane: 0xd8d0c0, gem: 0x2a6fd6, wood: 0xb98a58,
  },
  b: {
    accent: 0xd02a20, tabard: 0x9e1820, royal: 0x8e1a22, steel: 0x2c2e34, darksteel: 0x17181b, bronze: 0x2e3036,
    horse_coat: 0x1d1714, horse_mane: 0x0a0807, gem: 0xd01818, wood: 0x2a1a10,
  },
};
/**
 * Textured outfits (cloth and leather) are multiplied by these: White lightened towards cream,
 * Black darkened towards crimson-black, so the armies read apart even at a glance.
 */
const OUTFIT_TINT: Record<Color, [number, number, number]> = { w: [1.55, 1.5, 1.4], b: [0.42, 0.2, 0.2] };
const HAIR_TINT: Record<Color, number> = { w: 0xc9a06a, b: 0x1c1410 };

/** One shared material per side and name, so 16 pieces of an army don't make 16 copies. */
const materialCache = new Map<string, Material>();
function sideMaterial(m: Material, color: Color): Material {
  const key = `${color}:${m.uuid}`;
  let out = materialCache.get(key);
  if (!out) {
    const c = m.clone() as MeshStandardMaterial;
    const hex = SIDE[color][m.name];
    if (hex !== undefined) c.color = new ThreeColor(hex);
    else if (m.name.startsWith('MI_Hair')) c.color = new ThreeColor(HAIR_TINT[color]);
    else if (m.name.startsWith('MI_') && !m.name.includes('Superhero') && !m.name.includes('Eyes')) c.color = new ThreeColor().setRGB(...OUTFIT_TINT[color]);
    out = c;
    materialCache.set(key, out);
  }
  return out;
}

function recolour(root: Object3D, color: Color): void {
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    // Skinned meshes move far from their bind pose (a knight's charge); don't let culling hide them.
    mesh.frustumCulled = false;
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map((m) => sideMaterial(m, color)) : sideMaterial(mesh.material, color);
  });
}

export interface PlayOptions {
  fade?: number;
  loop?: boolean;
  speed?: number;
  /** Start this far into the clip (seconds of clip time). */
  from?: number;
}

/** A skeleton with its clips: a character, or the knight's horse. */
export class Rig {
  readonly mixer: AnimationMixer;
  private actions = new Map<string, AnimationAction>();
  current: AnimationAction | null = null;
  currentName = '';

  constructor(
    readonly object: Object3D,
    clips: AnimationClip[],
  ) {
    this.mixer = new AnimationMixer(object);
    for (const c of clips) this.actions.set(c.name, this.mixer.clipAction(c));
  }

  has(name: string): boolean {
    return this.actions.has(name);
  }

  /** Length of a clip in seconds (at speed 1). */
  length(name: string): number {
    return this.actions.get(name)?.getClip().duration ?? 0;
  }

  /** Cross-fade to a clip. Returns how long it lasts at the given speed. */
  play(name: string, o: PlayOptions = {}): number {
    const next = this.actions.get(name);
    if (!next) return 0;
    const { fade = 0.2, loop = false, speed = 1, from = 0 } = o;
    next.reset();
    next.setLoop(loop ? LoopRepeat : LoopOnce, Infinity);
    next.clampWhenFinished = !loop;
    next.timeScale = speed;
    next.time = from;
    next.enabled = true;
    next.setEffectiveWeight(1);
    next.play();
    if (this.current && this.current !== next) {
      if (fade > 0) this.current.crossFadeTo(next, fade, false);
      else this.current.stop();
    }
    this.current = next;
    this.currentName = name;
    return (next.getClip().duration - from) / Math.max(0.01, speed);
  }

  /** Jump the current clip to its end pose. */
  toEnd(): void {
    if (!this.current) return;
    this.current.time = this.current.getClip().duration;
    this.mixer.update(0);
  }
}

/** A Warriors piece. `root` is moved on the board; `body` is the scaled model inside it. */
export class Actor implements PieceModel {
  readonly root = new Group();
  readonly parts: Record<string, Object3D> = {};
  readonly rig: Rig | null;
  /** The knight's horse. */
  readonly horse: Rig | null = null;
  /** The knight himself (seated on the horse's saddle). */
  readonly rider: Object3D | null = null;
  private bowString: Line | null = null;
  private stringHand: Bone | null = null;
  mood: 'calm' | 'fear' | 'yield' = 'calm';

  constructor(
    readonly kind: Kind,
    readonly color: Color,
    templates: Record<string, Template>,
  ) {
    const t = templates[FILES[kind]];
    const body = cloneSkinned(t.scene) as Group;
    recolour(body, color);
    body.scale.setScalar(SCALE[kind]);
    this.root.userData.facing = color === 'w' ? Math.PI : 0;
    this.root.rotation.y = this.root.userData.facing;
    this.parts.body = body;

    if (kind === 'n') {
      const h = templates.horse;
      const horse = cloneSkinned(h.scene) as Group;
      recolour(horse, color);
      horse.scale.setScalar(SCALE.n);
      this.horse = new Rig(horse, h.clips);
      this.horse.play('idle', { loop: true, fade: 0 });
      this.root.add(horse);
      this.parts.horse = horse;
      // Seat the rider: his hips go on the saddle mark, at his own scale.
      this.rig = new Rig(body, t.clips);
      this.rig.play('ride', { loop: true, fade: 0 });
      this.rig.mixer.update(0);
      this.horse.mixer.update(0);
      const seat = horse.getObjectByName('saddle_seat') ?? seatOnSaddle(horse);
      seat.add(body);
      horse.updateMatrixWorld(true);
      const seatScale = seat.getWorldScale(new Vector3()).x;
      body.scale.setScalar(SCALE.n / seatScale);
      body.position.set(0, 0, 0);
      body.updateMatrixWorld(true);
      const pelvis = body.getObjectByName('pelvis');
      if (pelvis) {
        const p = seat.worldToLocal(pelvis.getWorldPosition(new Vector3()));
        body.position.sub(p);
      }
      this.rider = body;
    } else if (kind !== 'r') {
      this.rig = new Rig(body, t.clips);
      this.rig.play('idle', { loop: true, fade: 0, from: Math.random() * 2 });
      this.root.add(body);
    } else {
      this.rig = null;
      this.root.add(body);
    }

    body.traverse((o) => {
      if (o.name && !(o.name in this.parts)) this.parts[o.name] = o;
    });
    if (kind === 'b') this.makeBowString();
  }

  /** The archer's bowstring: tip to tip, pulled back by the drawing hand while he shoots. */
  private makeBowString(): void {
    const geo = new BufferGeometry().setFromPoints([new Vector3(), new Vector3(), new Vector3()]);
    this.bowString = new Line(geo, new LineBasicMaterial({ color: 0xe8e0c8 }));
    this.bowString.frustumCulled = false;
    this.bowString.userData.ownGeometry = true;
    this.root.add(this.bowString);
    this.stringHand = (this.parts.hand_r as Bone) ?? null;
  }

  /** Is the archer drawing (string follows his hand)? */
  drawing = false;

  tick(dt: number): void {
    this.rig?.mixer.update(dt);
    this.horse?.mixer.update(dt);
    if (this.bowString) this.updateString();
  }

  private updateString(): void {
    const top = this.parts.tip_top;
    const bottom = this.parts.tip_bottom;
    const line = this.bowString!;
    if (!top || !bottom || !top.parent || this.parts.bow_top?.userData.broken) {
      line.visible = false;
      return;
    }
    line.visible = true;
    this.root.updateMatrixWorld(true);
    const a = this.root.worldToLocal(top.getWorldPosition(new Vector3()));
    const b = this.root.worldToLocal(bottom.getWorldPosition(new Vector3()));
    const mid = a.clone().lerp(b, 0.5);
    if (this.drawing && this.stringHand) mid.copy(this.root.worldToLocal(this.stringHand.getWorldPosition(new Vector3())));
    const pos = line.geometry.attributes.position;
    pos.setXYZ(0, a.x, a.y, a.z);
    pos.setXYZ(1, mid.x, mid.y, mid.z);
    pos.setXYZ(2, b.x, b.y, b.z);
    pos.needsUpdate = true;
  }

  /** Give this piece its own materials, so it can fade without fading its whole army. */
  ownMaterials(): Material[] {
    const own: Material[] = [];
    this.root.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh && !(o as Line).isLine) return;
      const swap = (m: Material) => {
        const c = m.clone();
        c.transparent = true;
        own.push(c);
        return c;
      };
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material as Material);
    });
    this.root.userData.ownMaterials = own;
    return own;
  }

  dispose(): void {
    for (const m of (this.root.userData.ownMaterials as Material[] | undefined) ?? []) m.dispose();
    this.bowString?.geometry.dispose();
    this.rig?.mixer.stopAllAction();
    this.horse?.mixer.stopAllAction();
  }

  /** Where a part is in the world (e.g. the cannon's muzzle, the queen's potion hand). */
  worldOf(name: string, fallback?: Vector3): Vector3 {
    const p = this.parts[name];
    if (!p) return fallback ?? this.root.position.clone();
    this.root.updateMatrixWorld(true);
    return p.getWorldPosition(new Vector3());
  }
}

/**
 * Where the rider's hips go: the middle of the top of the saddle, carried by the bone the saddle
 * rides on so the rider moves with the horse. (The model's own "saddle_seat" mark is an empty node,
 * which the file optimiser drops, so it is rebuilt here from the saddle itself.)
 */
function seatOnSaddle(horse: Object3D): Object3D {
  const saddle = horse.getObjectByName('saddle');
  const seat = new Object3D();
  seat.name = 'saddle_seat';
  if (!saddle?.parent) {
    horse.add(seat);
    return seat;
  }
  horse.updateMatrixWorld(true);
  const box = new Box3().setFromObject(saddle);
  const top = new Vector3((box.min.x + box.max.x) / 2, box.max.y, (box.min.z + box.max.z) / 2);
  saddle.parent.add(seat);
  seat.position.copy(saddle.parent.worldToLocal(top));
  return seat;
}
