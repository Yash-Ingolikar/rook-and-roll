/**
 * Warriors: animated medieval armies. Swordsman (pawn), Archer (bishop), Cannon (rook), Knight on
 * his horse (knight), Queen and King. Models and clips come from GLB files made in Blender
 * (`tools/blender/`); every scene below is choreographed in code on top of those clips.
 *
 * Each capture is a short scene: the attacker closes in (or shoots from range), strikes, and the
 * victim dies in its own way. No blood: soldiers fall, the queen turns to dust, the cannon
 * shatters, the archer's bow snaps and he surrenders, the knight is thrown and his horse bolts.
 */
import { Group, Mesh, Quaternion, Vector3, type AnimationClip, type Object3D } from 'three';

import type { Color, Kind } from '@rook-and-roll/engine';
import type { Anim, Mood, PieceModel, PieceSet, Stage } from '../types';
import { Actor, FILES, type Template } from './actor';
import { Effects } from './fx';
import { easeInOut, easeOut, instant, parallel, sequence, tween } from './tween';

const templates: Record<string, Template> = {};
/** Which copy of the models is loaded (or loading): full detail, or the lighter one for phones. */
let loading: { lite: boolean; done: Promise<void> } | null = null;
const fx = new Effects();

/** Each warrior's name in the sound files. */
const NAME: Record<Kind, string> = { p: 'pawn', k: 'king', q: 'queen', b: 'archer', n: 'knight', r: 'rook' };

/**
 * Recorded sounds, served from `public/sets/warriors/sounds/` (free CC0/CC-BY clips from
 * OpenGameArt, credited in CREDITS.md; rebuilt by tools/sounds/). Footsteps loop while a piece
 * travels; the others play once.
 */
export const SOUND_NAMES = [
  ...(['p', 'k', 'q', 'b', 'n', 'r'] as Kind[]).flatMap((k) => [`walk-${NAME[k]}`, `attack-${NAME[k]}`]),
  ...(['p', 'q', 'b', 'n', 'r'] as Kind[]).map((k) => `defeat-${NAME[k]}`),
  'check',
  'checkmate',
];

/** Footstep loops still running (stopped when the board is reset). */
const loops = new Set<() => void>();

/** Loop a piece's footsteps; returns the stop function. */
function footsteps(stage: Stage, a: Actor): () => void {
  const stop = stage.sample(`walk-${NAME[a.kind]}`, { loop: true, volume: 0.45 });
  const end = () => {
    loops.delete(end);
    stop();
  };
  loops.add(end);
  return end;
}

/** Model files, served from `public/sets/warriors/`. */
async function loadAll(lite: boolean): Promise<void> {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/libs/meshopt_decoder.module.js'),
  ]);
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const base = `${import.meta.env.BASE_URL ?? '/'}sets/warriors/${lite ? 'lite/' : ''}`;
  const names = MODEL_FILES;
  await Promise.all(
    names.map(async (n) => installModel(n, await loader.loadAsync(`${base}${n}.glb`))),
  );
}

/** The model files the set needs, without extension: one per piece kind plus the knight's horse. */
export const MODEL_FILES: string[] = [...new Set([...Object.values(FILES), 'horse'])];

/**
 * Takes one loaded model file into the set. The browser does this from `load()`; tests and tools
 * that read the files another way call it themselves.
 */
export function installModel(name: string, gltf: { scene: Group; animations: AnimationClip[] }): void {
  // Loose props that the scenes copy (the archer's spare arrow) are not part of the body.
  const arrow = gltf.scene.getObjectByName('arrow_prop');
  if (arrow) {
    arrow.parent?.remove(arrow);
    templates.arrow = { scene: wrap(arrow), clips: [] };
  }
  templates[name] = { scene: gltf.scene, clips: gltf.animations };
}
const wrap = (o: Object3D) => {
  const g = new Group();
  o.position.set(0, 0, 0);
  g.add(o);
  return g;
};

const actor = (m: PieceModel) => m as Actor;
const flat = (v: Vector3) => new Vector3(v.x, 0, v.z);

/** Turn to look from `from` towards `to` (instantly). */
function face(root: Object3D, from: Vector3, to: Vector3): void {
  if (Math.abs(to.x - from.x) + Math.abs(to.z - from.z) > 1e-6) root.rotation.y = Math.atan2(to.x - from.x, to.z - from.z);
}

/** Turn smoothly to an angle, the short way round. */
function turnTo(root: Object3D, angle: number, seconds = 0.25): Anim {
  const start = root.rotation.y;
  const delta = Math.atan2(Math.sin(angle - start), Math.cos(angle - start));
  return tween(seconds, (t) => (root.rotation.y = start + delta * easeInOut(t)), () => (root.rotation.y = angle));
}
const turnHome = (root: Object3D) => turnTo(root, root.userData.facing as number);

/** Wait, doing nothing. */
const wait = (seconds: number): Anim => tween(seconds, () => {});

/** Natural ground speed of each gait at board scale, in squares per second. */
const GAIT = { walk: 0.75, run: 1.9, gallop: 2.6, horse_walk: 1.0 };

/**
 * Travel from the piece's current spot to `to`, playing a walk or run that matches the distance.
 * Cannons roll on their wheels. Ends facing the way it went.
 */
function travel(a: Actor, to: Vector3, stage: Stage, o: { run?: boolean; leap?: boolean } = {}): Anim {
  const root = a.root;
  let start = new Vector3();
  let dist = 0;
  let seconds = 0;
  let quiet = () => {};
  return sequence(
    () =>
      instant(() => {
        start = root.position.clone();
        dist = flat(start).distanceTo(flat(to));
        face(root, start, to);
      }),
    () => {
      if (dist < 1e-3) return instant(() => {});
      quiet = footsteps(stage, a);
      const run = o.run ?? dist > 1.6;
      seconds = Math.min(2.2, Math.max(0.55, 0.35 + dist * (run ? 0.22 : 0.42)));
      const speed = dist / seconds;
      if (a.kind === 'r') {
        return tween(seconds, (t) => {
          const e = easeInOut(t);
          root.position.lerpVectors(start, to, e);
          for (const w of [a.parts.wheel_L, a.parts.wheel_R]) if (w) w.rotation.x = (e * dist) / 0.16;
        });
      }
      if (a.kind === 'n' && a.horse) {
        const leap = !!o.leap;
        a.horse.play(leap ? 'jump' : run ? 'run' : 'walk', { loop: !leap, speed: leap ? a.horse.length('jump') / seconds : speed / (run ? GAIT.gallop : GAIT.horse_walk) });
        return tween(seconds, (t) => {
          root.position.lerpVectors(start, to, leap ? easeInOut(t) : t);
          root.position.y = leap ? Math.sin(Math.PI * t) * 0.45 : 0;
        });
      }
      const gait = run && a.rig?.has('run') ? 'run' : 'walk';
      a.rig?.play(gait, { loop: true, speed: Math.min(2.4, Math.max(0.8, speed / (gait === 'run' ? GAIT.run : GAIT.walk))) });
      return tween(seconds, (t) => root.position.lerpVectors(start, to, t));
    },
    () =>
      instant(() => {
        quiet();
        root.position.copy(to);
        if (a.kind === 'n') a.horse?.play('idle', { loop: true, fade: 0.3 });
        else if (a.kind !== 'r') a.rig?.play(a.mood === 'fear' ? 'fear' : 'idle', { loop: true, fade: 0.25 });
      }),
  );
}

/** Play a clip once and wait `fraction` of it (the moment the blow lands). */
function strike(a: Actor, clip: string, o: { speed?: number; at?: number; rig?: 'rider' | 'horse' } = {}): Anim {
  const { speed = 1, at = 1 } = o;
  const rig = o.rig === 'horse' ? a.horse : a.rig;
  let length = 0;
  return sequence(
    () => instant(() => (length = rig?.play(clip, { speed, fade: 0.12 }) ?? 0)),
    () => wait(length * at),
  );
}

/** Back to the resting loop. */
const settle = (a: Actor) =>
  instant(() => {
    if (a.kind === 'n') {
      a.rig?.play('ride', { loop: true, fade: 0.3 });
      a.horse?.play('idle', { loop: true, fade: 0.3 });
    } else a.rig?.play('idle', { loop: true, fade: 0.3 });
  });

/** Stop this far (in squares) from a melee target. */
const REACH: Partial<Record<Kind, number>> = { p: 0.7, k: 0.95, n: 1.05, q: 1.7 };

function approach(a: Actor, target: Vector3, reach: number, run: boolean, stage: Stage): Anim {
  let stop = new Vector3();
  return sequence(
    () =>
      instant(() => {
        const from = a.root.position.clone();
        const dir = flat(target).sub(flat(from));
        const d = dir.length();
        stop = d > reach ? flat(from).add(dir.setLength(d - reach)) : flat(from);
      }),
    () => (flat(a.root.position).distanceTo(stop) > 0.05 ? travel(a, stop, stage, { run }) : instant(() => face(a.root, a.root.position, target))),
    () => instant(() => face(a.root, a.root.position, target)),
  );
}

function attack(piece: PieceModel, _from: Vector3, target: Vector3, _ranged: boolean, stage: Stage): Anim {
  const a = actor(piece);
  const chest = target.clone().setY(0.5);
  switch (a.kind) {
    case 'p':
      // Charges in fearlessly and cuts.
      return sequence(
        () => approach(a, target, REACH.p!, true, stage),
        () => instant(() => stage.sample('attack-pawn')),
        () => strike(a, 'attack', { speed: 1.35, at: 0.42 }),
        () => instant(() => sparks(stage, chest)),
      );
    case 'k':
      return sequence(
        () => approach(a, target, REACH.k!, false, stage),
        () => instant(() => stage.sample('attack-king')),
        () => strike(a, 'attack', { speed: 1.5, at: 0.3 }),
        () => instant(() => sparks(stage, chest)),
      );
    case 'n':
      return sequence(
        () => approach(a, target, REACH.n!, true, stage),
        () => instant(() => stage.sample('attack-knight')),
        () => parallel(strike(a, 'ride_attack', { speed: 1.2, at: 0.62 }), strike(a, 'idle', { rig: 'horse', at: 0 })),
        () => instant(() => sparks(stage, chest)),
      );
    case 'q':
      return queenThrow(a, target, stage);
    case 'b':
      return archerShot(a, target, stage);
    case 'r':
      return cannonShot(a, target, stage);
  }
}

/** Steel meets steel (the sound is in the attacker's clip). */
function sparks(stage: Stage, at: Vector3): void {
  fx.puff(stage.scene, 'spark', at, { n: 8, speed: 1.6, size: 0.12, life: 0.25, up: 0.6, grow: 0.5 });
}

/** The Queen steps within reach and hurls a glowing potion that bursts on her victim. */
function queenThrow(a: Actor, target: Vector3, stage: Stage): Anim {
  let length = 0;
  let landed = false;
  const potion = () => [a.parts.potion, a.parts.potion_liquid].filter(Boolean);
  return sequence(
    () => approach(a, target, REACH.q!, false, stage),
    () => instant(() => (length = a.rig?.play('attack', { speed: 1.4, fade: 0.15 }) ?? 0)),
    () => wait(length * 0.5),
    () =>
      instant(() => {
        stage.sample('attack-queen');
        const from = a.worldOf('potion', a.root.position.clone().setY(0.8));
        for (const p of potion()) p.visible = false;
        const flask = new Mesh((a.parts.potion as Mesh).geometry, (a.parts.potion as Mesh).material);
        flask.add(new Mesh((a.parts.potion_liquid as Mesh).geometry, (a.parts.potion_liquid as Mesh).material));
        flask.scale.setScalar(0.5);
        flask.userData.spin = true;
        fx.fly(stage.scene, flask, from, target.clone().setY(0.45), {
          seconds: 0.55,
          height: 0.6,
          trail: 'potion',
          hit: (at) => {
            landed = true;
            fx.puff(stage.scene, 'potion', at, { n: 26, speed: 1.6, size: 0.3, life: 0.6, up: 0.8 });
            fx.puff(stage.scene, 'smoke', at, { n: 8, speed: 0.6, size: 0.35, life: 1.2, up: 0.4 });
            fx.flash(stage.scene, at, 0x60ff80, 5);
          },
        });
      }),
    () => ({ update: () => landed, finish: () => {} }),
    () =>
      instant(() => {
        for (const p of potion()) p.visible = true;
      }),
    () => settle(a),
  );
}

/** The Archer draws, looses, and the arrow flies to its mark. */
function archerShot(a: Actor, target: Vector3, stage: Stage): Anim {
  let length = 0;
  let landed = false;
  return sequence(
    () => turnTo(a.root, Math.atan2(target.x - a.root.position.x, target.z - a.root.position.z)),
    () =>
      instant(() => {
        length = a.rig?.play('shoot', { fade: 0.15 }) ?? 0;
        a.drawing = true;
        stage.sample('attack-archer');
      }),
    () => wait(length * (1.0 / 1.8)),
    () =>
      instant(() => {
        a.drawing = false;
        const arrow = templates.arrow?.scene.clone() ?? new Group();
        arrow.scale.setScalar(0.48);
        const from = a.worldOf('hand_l', a.root.position.clone().setY(0.75));
        const to = target.clone().setY(0.55);
        const seconds = Math.max(0.18, from.distanceTo(to) / 10);
        fx.fly(stage.scene, arrow, from, to, {
          seconds,
          height: 0.05,
          aim: true,
          hit: (at) => {
            landed = true;
            fx.puff(stage.scene, 'spark', at, { n: 5, speed: 0.8, size: 0.1, life: 0.2 });
          },
        });
      }),
    () => ({ update: () => landed, finish: () => {} }),
    () => settle(a),
  );
}

/** The Cannon swings round, recoils and lobs a fireball that bursts on the target. */
function cannonShot(a: Actor, target: Vector3, stage: Stage): Anim {
  const root = a.root;
  let landed = false;
  let home = new Vector3();
  return sequence(
    () => turnTo(root, Math.atan2(target.x - root.position.x, target.z - root.position.z), 0.35),
    () =>
      instant(() => {
        home = root.position.clone();
        stage.sample('attack-rook');
        const muzzle = a.worldOf('barrel', root.position.clone().setY(0.4));
        const fwd = new Vector3(Math.sin(root.rotation.y), 0, Math.cos(root.rotation.y));
        muzzle.addScaledVector(fwd, 0.45).setY(0.4);
        fx.puff(stage.scene, 'fire', muzzle, { n: 14, speed: 1.2, size: 0.3, life: 0.35, up: 0.3 });
        fx.puff(stage.scene, 'smoke', muzzle, { n: 10, speed: 0.6, size: 0.3, life: 1.3, up: 0.25 });
        fx.flash(stage.scene, muzzle);
        const ball = fx.fireball();
        const to = target.clone().setY(0.4);
        fx.fly(stage.scene, ball, muzzle, to, {
          seconds: Math.max(0.35, muzzle.distanceTo(to) / 7),
          height: 0.25 + muzzle.distanceTo(to) * 0.08,
          trail: 'fire',
          hit: (at) => {
            landed = true;
            fx.puff(stage.scene, 'fire', at, { n: 28, speed: 2.1, size: 0.45, life: 0.5 });
            fx.puff(stage.scene, 'smoke', at, { n: 14, speed: 1, size: 0.45, life: 1.8 });
            fx.flash(stage.scene, at, 0xff8a30, 8, 0.5);
          },
        });
      }),
    // recoil: jolt back along the barrel and roll forward again
    () =>
      tween(0.4, (t) => {
        const back = Math.sin(Math.min(1, t * 3) * Math.PI) * 0.15 * (1 - t);
        root.position.set(home.x - Math.sin(root.rotation.y) * back, 0, home.z - Math.cos(root.rotation.y) * back);
      }),
    () => ({ update: () => landed, finish: () => {} }),
  );
}

/** Sink into the board in a puff of dust, then vanish. */
function sinkAway(a: Actor, stage: Stage, after = 0.4, seconds = 0.7): Anim {
  return sequence(
    () => wait(after),
    () => instant(() => fx.puff(stage.scene, 'dust', a.root.position.clone().setY(0.1), { n: 12, speed: 0.8, size: 0.4, life: 1.1, up: 0.3 })),
    () => fade(a, seconds, true),
  );
}

/** Fade the piece out (and sink it a little). */
function fade(a: Actor, seconds: number, sink: boolean): Anim {
  let mats: { opacity: number }[] = [];
  let y0 = 0;
  return sequence(
    () =>
      instant(() => {
        mats = a.ownMaterials() as unknown as { opacity: number }[];
        y0 = a.root.position.y;
      }),
    () =>
      tween(
        seconds,
        (t) => {
          for (const m of mats) m.opacity = 1 - t;
          if (sink) a.root.position.y = y0 - 0.35 * easeOut(t);
        },
        () => (a.root.visible = false),
      ),
  );
}

function die(piece: PieceModel, stage: Stage): Anim {
  const a = actor(piece);
  switch (a.kind) {
    case 'p':
      // Dies with pride: a last salute (in cinematic captures), then falls.
      return stage.quick
        ? sequence(
            () => instant(() => stage.sample('defeat-pawn')),
            () => strike(a, 'hit', { at: 0.45 }),
            () => strike(a, 'death', { at: 0.8 }),
            () => sinkAway(a, stage, 0.05, 0.5),
          )
        : sequence(
            () => instant(() => stage.sample('defeat-pawn')),
            () => strike(a, 'hit', { at: 0.6 }),
            () => strike(a, 'salute', { at: 0.35, speed: 1.4 }),
            () => strike(a, 'death', { at: 1 }),
            () => sinkAway(a, stage),
          );
    case 'b':
      return archerSurrender(a, stage);
    case 'q':
      return queenDust(a, stage);
    case 'n':
      return knightThrown(a, stage);
    case 'r':
      return cannonShatter(a, stage);
    case 'k':
      // The King is never captured; checkmate is his scene (see react).
      return fade(a, 0.5, false);
  }
}

/** The bow snaps in two, he drops to his knees with his hands up, and is led away (fades). */
function archerSurrender(a: Actor, stage: Stage): Anim {
  return sequence(
    () => strike(a, 'hit', { at: 0.5 }),
    () =>
      instant(() => {
        stage.sample('defeat-archer');
        const halves = [a.parts.bow_top, a.parts.bow_bottom, a.parts.bow_grip].filter(Boolean);
        a.root.updateMatrixWorld(true);
        const loose: Object3D[] = [];
        for (const h of halves) {
          h.userData.broken = true;
          stage.scene.attach(h);
          loose.push(h);
        }
        if (a.parts.bow_top) a.parts.bow_top.userData.broken = true;
        fx.debris(stage.scene, loose, a.root.position.clone().setY(0.6), { power: 0.45, linger: 2.2 });
      }),
    () => strike(a, 'surrender', { at: stage.quick ? 0.55 : 0.8 }),
    () => wait(stage.quick ? 0 : 0.5),
    () => fade(a, stage.quick ? 0.45 : 0.8, false),
  );
}

/** She screams, clutches her head, and crumbles into dust that drifts away. */
function queenDust(a: Actor, stage: Stage): Anim {
  return sequence(
    () =>
      instant(() => {
        stage.sample('defeat-queen');
        a.rig?.play('death', { speed: 1.1, fade: 0.1 });
      }),
    () => wait(stage.quick ? 0.55 : 0.9),
    () =>
      instant(() => {
        const at = a.root.position.clone().setY(0.45);
        fx.puff(stage.scene, 'dust', at, { n: 40, speed: 0.5, size: 0.22, life: 1.8, up: 0.7, grow: 1.5, spread: 0.45 });
      }),
    () => fade(a, stage.quick ? 0.45 : 0.7, true),
  );
}

/** The knight is thrown from the saddle and falls; his horse rears, neighs and bolts off the board. */
function knightThrown(a: Actor, stage: Stage): Anim {
  const rider = a.rider;
  return sequence(
    () =>
      instant(() => {
        stage.sample('defeat-knight');
        a.horse?.play('rear', { fade: 0.15 });
        if (rider) {
          a.root.updateMatrixWorld(true);
          stage.scene.attach(rider);
          fx.add(stage.scene, rider, () => !rider.visible);
          a.rig?.play('fall', { fade: 0.1 });
        }
      }),
    () => {
      if (!rider) return wait(0.8);
      const start = rider.position.clone();
      const side = new Vector3(Math.cos(a.root.rotation.y), 0, -Math.sin(a.root.rotation.y)).multiplyScalar(0.55);
      const end = flat(start).add(side);
      return tween(0.7, (t) => {
        rider.position.lerpVectors(start, end, t);
        rider.position.y = start.y * (1 - t * t) + Math.sin(t * Math.PI) * 0.1;
      });
    },
    () =>
      parallel(
        sequence(
          () => instant(() => a.rig?.play('death', { fade: 0.1, from: 0.4 })),
          () => wait(stage.quick ? 0.6 : 1.6),
          () => instant(() => fx.puff(stage.scene, 'dust', rider ? rider.position.clone().setY(0.1) : a.root.position, { n: 10, size: 0.35, life: 1 })),
          () =>
            tween(0.6, (t) => {
              if (rider) rider.position.y = -0.3 * t;
            }, () => {
              if (rider) rider.visible = false;
            }),
        ),
        // the horse bolts home: away from the enemy, off the board edge
        sequence(
          () => wait(0.3),
          () => {
            const from = a.root.position.clone();
            const away = new Vector3(0, 0, a.color === 'w' ? 1 : -1);
            const to = from.clone().add(away.multiplyScalar(5.5));
            face(a.root, from, to);
            a.horse?.play('run', { loop: true, speed: 1.3 });
            return tween(stage.quick ? 1.1 : 1.5, (t) => a.root.position.lerpVectors(from, to, t));
          },
          () => fade(a, 0.4, false),
        ),
      ),
    () =>
      instant(() => {
        a.root.visible = false;
      }),
  );
}

/** The whole mechanism blows apart: barrel, wheels and planks fly and scatter. */
function cannonShatter(a: Actor, stage: Stage): Anim {
  return sequence(
    () =>
      instant(() => {
        stage.sample('defeat-rook');
        const center = a.root.position.clone().setY(0.2);
        fx.puff(stage.scene, 'fire', center.clone().setY(0.35), { n: 18, speed: 1.6, size: 0.4, life: 0.4 });
        fx.puff(stage.scene, 'smoke', center.clone().setY(0.35), { n: 14, speed: 1, size: 0.45, life: 2 });
        const cannon = a.parts.cannon ?? a.parts.body;
        a.root.updateMatrixWorld(true);
        const parts = [...cannon.children];
        for (const p of parts) stage.scene.attach(p);
        fx.debris(stage.scene, parts, center, { power: 0.9, linger: 2.6 });
        a.root.visible = false;
      }),
    () => wait(0.6),
  );
}

function promote(piece: PieceModel, into: PieceModel, stage: Stage): Anim {
  const at = piece.root.position.clone();
  return sequence(
    () =>
      instant(() => {
        stage.sound('evolve');
        fx.puff(stage.scene, 'spark', at.clone().setY(0.5), { n: 24, speed: 1.2, size: 0.25, life: 0.7, up: 0.8, spread: 0.3 });
        fx.flash(stage.scene, at.clone().setY(0.6), 0xfff0b0, 6, 0.6);
      }),
    () => fade(actor(piece), 0.35, false),
    () =>
      instant(() => {
        into.root.visible = true;
        into.root.scale.setScalar(0.01);
      }),
    () => tween(0.35, (t) => into.root.scale.setScalar(Math.max(0.01, easeOut(t))), () => into.root.scale.setScalar(1)),
  );
}

/** The King: frightened in check, yields at checkmate (sword dropped, crown rolls away). */
function react(piece: PieceModel, mood: Mood, stage: Stage): Anim {
  const a = actor(piece);
  if (a.kind !== 'k' || a.mood === mood) return instant(() => {});
  a.mood = mood;
  if (mood === 'fear') {
    return sequence(
      () =>
        instant(() => {
          stage.sample('check');
          a.rig?.play('fear', { loop: true, fade: 0.2 });
        }),
      () => wait(0.6),
    );
  }
  if (mood === 'calm') return instant(() => a.rig?.play('idle', { loop: true, fade: 0.4 }));
  return sequence(
    () =>
      instant(() => {
        stage.sample('checkmate');
        a.rig?.play('yield', { fade: 0.25 });
      }),
    () => wait(0.9),
    () =>
      instant(() => {
        a.root.updateMatrixWorld(true);
        remember(a);
        const sword = a.parts.greatsword;
        if (sword) {
          stage.scene.attach(sword);
          fx.debris(stage.scene, [sword], a.root.position.clone().add(new Vector3(0.3, 0.5, 0)), { power: 0.25, linger: 1e9 });
        }
        const crown = a.parts.crown;
        if (crown) {
          stage.scene.attach(crown);
          const from = crown.position.clone();
          // It rolls off to his side and stays on his own square, where both players can see it.
          const ry = a.root.rotation.y;
          const forward = new Vector3(Math.sin(ry), 0, Math.cos(ry));
          const side = new Vector3(Math.cos(ry), 0, -Math.sin(ry));
          const to = flat(a.root.position).addScaledVector(side, -0.36).addScaledVector(forward, 0.22).setY(0.06);
          let age = 0;
          fx.add(stage.scene, crown, (dt) => {
            age += dt;
            const k = Math.min(1, age / 1.1);
            crown.position.lerpVectors(from, to, easeOut(k));
            crown.position.y = Math.max(0.06, from.y * (1 - k * k) + Math.abs(Math.sin(k * Math.PI * 3)) * 0.12 * (1 - k));
            crown.rotation.x = k * Math.PI * 0.5;
            crown.rotation.z += dt * 6 * (1 - k);
            return false; // stays on the board until the game ends
          });
        }
      }),
    () => wait(1.6),
  );
}

/** Where the King's sword and crown sit on him, kept when he lets go of them so a new game can give them back. */
const regalia = new WeakMap<Actor, { part: Object3D; parent: Object3D; position: Vector3; quaternion: Quaternion; scale: Vector3 }[]>();

function remember(a: Actor): void {
  if (regalia.has(a)) return;
  const kept = [a.parts.greatsword, a.parts.crown].flatMap((part) =>
    part?.parent ? [{ part, parent: part.parent, position: part.position.clone(), quaternion: part.quaternion.clone(), scale: part.scale.clone() }] : [],
  );
  regalia.set(a, kept);
}

/** Puts the sword back in the King's hand and the crown back on his head. */
function giveBack(a: Actor): void {
  for (const r of regalia.get(a) ?? []) {
    r.part.removeFromParent();
    r.parent.add(r.part);
    r.part.position.copy(r.position);
    r.part.quaternion.copy(r.quaternion);
    r.part.scale.copy(r.scale);
    r.part.visible = true;
    delete r.part.userData.fx;
  }
  regalia.delete(a);
}

/** Mood without animation, for when the scene jumps (undo, reconnect, a game opened mid-way). */
function pose(piece: PieceModel, mood: Mood): void {
  const a = actor(piece);
  if (a.kind !== 'k') return;
  a.mood = mood;
  giveBack(a);
  for (const part of [a.parts.greatsword, a.parts.crown]) if (part) part.visible = mood !== 'yield';
  if (mood === 'fear') a.rig?.play('fear', { loop: true, fade: 0 });
  else if (mood === 'yield') {
    a.rig?.play('yield', { fade: 0 });
    a.rig?.toEnd();
  } else a.rig?.play('idle', { loop: true, fade: 0 });
}

export const warriors: PieceSet = {
  id: 'warriors',
  name: 'Warriors',
  load: ({ lite = false } = {}) => {
    if (loading?.lite !== lite) {
      const done = loadAll(lite).catch((e) => {
        if (loading?.done === done) loading = null;
        return Promise.reject(e);
      });
      loading = { lite, done };
    }
    return loading.done;
  },
  build: (kind: Kind, color: Color) => new Actor(kind, color, templates),
  move: (piece, _from, to, leap, stage) => sequence(() => travel(actor(piece), to, stage, { leap: leap && piece.kind === 'n' }), () => turnHome(piece.root)),
  attack,
  die,
  promote,
  react,
  pose,
  tick: (dt) => fx.tick(dt),
  reset: () => {
    fx.clear();
    for (const stop of [...loops]) stop();
  },
  sounds: () => Object.fromEntries(SOUND_NAMES.map((n) => [n, `${import.meta.env.BASE_URL ?? '/'}sets/warriors/sounds/${n}.mp3`])),
  prepare: (stage) => fx.prepare(stage.scene),
  samples: () => fx.samples(),
};
