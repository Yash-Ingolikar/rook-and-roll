/**
 * How warriors move, fight and fall. Cartoon style: a quick hit, the loser tips over and vanishes
 * in a puff of smoke. No blood. Timings: a step about 0.45 s, a capture about 1.5 s in all.
 */
import { Mesh, MeshBasicMaterial, Vector3, type Object3D } from 'three';
import type { Anim, PieceModel } from '../types';
import { GEO, mat } from './parts';
import { easeIn, easeInOut, easeOut, instant, parallel, sequence, tween } from './tween';

/** Melee fighters stop this far (in squares) short of their target to strike. */
const REACH = 0.55;

const faceTowards = (root: Object3D, from: Vector3, to: Vector3) => {
  if (Math.abs(to.x - from.x) + Math.abs(to.z - from.z) > 1e-6) root.rotation.y = Math.atan2(to.x - from.x, to.z - from.z);
};

/** Turn back to face the enemy, as every piece does when standing still. */
function turnHome(root: Object3D, seconds = 0.12): Anim {
  const start = root.rotation.y;
  const home = root.userData.facing as number;
  // Turn the short way round.
  const delta = Math.atan2(Math.sin(home - start), Math.cos(home - start));
  return tween(seconds, (t) => (root.rotation.y = start + delta * easeInOut(t)), () => (root.rotation.y = home));
}

export function move(piece: PieceModel, from: Vector3, to: Vector3, leap: boolean): Anim {
  const { root } = piece;
  const wheels = [piece.parts.wheelL, piece.parts.wheelR].filter(Boolean);
  const distance = from.distanceTo(to);
  return sequence(
    () => instant(() => faceTowards(root, from, to)),
    () =>
      tween(
        leap ? 0.55 : Math.min(0.6, 0.3 + distance * 0.06),
        (t) => {
          const e = easeInOut(t);
          root.position.lerpVectors(from, to, e);
          // Knights leap in an arc; everyone else bobs as they walk; cannons roll.
          root.position.y = from.y + (leap ? Math.sin(Math.PI * t) * 0.6 : Math.abs(Math.sin(t * Math.PI * 3)) * 0.04);
          for (const w of wheels) w.rotation.x = e * distance * 7;
        },
        () => root.position.copy(to),
      ),
    () => turnHome(root),
  );
}

function melee(piece: PieceModel, from: Vector3, target: Vector3): Anim {
  const { root } = piece;
  const arm = piece.parts.arm;
  const dir = target.clone().sub(from);
  const stop = from.clone().add(dir.clone().setLength(Math.max(0, dir.length() - REACH)));
  return sequence(
    () => instant(() => faceTowards(root, from, target)),
    () => tween(0.25, (t) => root.position.lerpVectors(from, stop, easeOut(t))),
    // Raise the weapon high, then bring it down hard.
    () =>
      tween(0.28, (t) => {
        if (arm) arm.rotation.x = t < 0.55 ? -2.6 * easeOut(t / 0.55) : -2.6 + 1.8 * easeIn((t - 0.55) / 0.45);
      }),
    () =>
      tween(
        0.2,
        (t) => {
          root.position.lerpVectors(stop, from, easeInOut(t));
          if (arm) arm.rotation.x = -0.8 * (1 - t);
        },
        () => root.position.copy(from),
      ),
    () => turnHome(root),
  );
}

/** An arrow (archers) or a cannonball (cannons) flying in an arc. Removed from the scene when it lands. */
function missile(kind: 'arrow' | 'ball', start: Vector3, end: Vector3, scene: Object3D): Anim {
  const shot =
    kind === 'arrow'
      ? new Mesh(GEO.box, mat('w', 'wood'))
      : new Mesh(GEO.sphere, mat('w', 'iron'));
  if (kind === 'arrow') shot.scale.set(0.014, 0.014, 0.3);
  else shot.scale.setScalar(0.06);
  const height = kind === 'arrow' ? 0.25 : 0.6;
  const at = (t: number) => new Vector3().lerpVectors(start, end, t).setY(start.y + (end.y - start.y) * t + Math.sin(Math.PI * t) * height);
  return tween(
    kind === 'arrow' ? 0.32 : 0.4,
    (t) => {
      if (!shot.parent) scene.add(shot);
      shot.position.copy(at(t));
      shot.lookAt(at(Math.min(1, t + 0.05)));
    },
    () => scene.remove(shot),
  );
}

/** A quick yellow flash at the cannon's muzzle. */
function flash(at: Vector3, scene: Object3D): Anim {
  const material = new MeshBasicMaterial({ color: '#ffd166', transparent: true });
  const ball = new Mesh(GEO.sphere, material);
  ball.position.copy(at);
  return tween(
    0.18,
    (t) => {
      if (!ball.parent) scene.add(ball);
      ball.scale.setScalar(0.05 + 0.15 * t);
      material.opacity = 1 - t;
    },
    () => {
      scene.remove(ball);
      material.dispose();
    },
  );
}

function ranged(piece: PieceModel, from: Vector3, target: Vector3, scene: Object3D): Anim {
  const { root } = piece;
  const isCannon = piece.kind === 'r';
  const arm = piece.parts.arm;
  const dir = target.clone().sub(from).setY(0).normalize();
  const muzzle = from.clone().add(dir.clone().multiplyScalar(isCannon ? 0.35 : 0.15)).setY(from.y + (isCannon ? 0.33 : 0.45));
  const hit = target.clone().setY(target.y + 0.3);
  return sequence(
    () => instant(() => faceTowards(root, from, target)),
    // The archer draws the bowstring; the cannon takes aim.
    () => tween(0.22, (t) => (isCannon ? undefined : arm && (arm.rotation.x = -1.3 * easeOut(t)))),
    () =>
      parallel(
        missile(isCannon ? 'ball' : 'arrow', muzzle, hit, scene),
        isCannon ? flash(muzzle, scene) : instant(() => {}),
        // Recoil: the cannon jumps back a little; the archer lowers the bow arm.
        tween(0.3, (t) => {
          if (isCannon) root.position.copy(from).addScaledVector(dir, -0.1 * Math.sin(Math.PI * t));
          else if (arm) arm.rotation.x = -1.3 * (1 - t);
        }, () => root.position.copy(from)),
      ),
    () => turnHome(root),
  );
}

export function attack(piece: PieceModel, from: Vector3, target: Vector3, isRanged: boolean, scene: Object3D): Anim {
  return isRanged ? ranged(piece, from, target, scene) : melee(piece, from, target);
}

/** Tip over, then vanish in a puff of smoke. */
export function die(piece: PieceModel, scene: Object3D): Anim {
  const { root } = piece;
  const puffs: Mesh[] = [];
  const material = new MeshBasicMaterial({ color: '#e7e5e4', transparent: true, depthWrite: false });
  const dirs = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2;
    return new Vector3(Math.cos(a), 0.6 + (i % 3) * 0.3, Math.sin(a));
  });
  return sequence(
    () => tween(0.3, (t) => (root.rotation.x = (-Math.PI / 2) * easeIn(t))),
    () =>
      tween(
        0.45,
        (t) => {
          if (!puffs.length) {
            for (const d of dirs) {
              const p = new Mesh(GEO.sphere, material);
              p.userData.dir = d;
              puffs.push(p);
              scene.add(p);
            }
          }
          if (t > 0.25) root.visible = false;
          for (const p of puffs) {
            p.position.copy(root.position).addScaledVector(p.userData.dir as Vector3, 0.08 + 0.25 * easeOut(t)).setY(root.position.y + 0.12 + (p.userData.dir as Vector3).y * 0.25 * easeOut(t));
            p.scale.setScalar(0.08 + 0.14 * easeOut(t));
          }
          material.opacity = 0.9 * (1 - t);
        },
        () => {
          for (const p of puffs) scene.remove(p);
          material.dispose();
          root.visible = false;
          root.rotation.x = 0;
        },
      ),
  );
}

/** The pawn shrinks away with a spin and its new piece grows in its place. */
export function promote(piece: PieceModel, into: PieceModel): Anim {
  return tween(
    0.5,
    (t) => {
      if (t < 0.5) {
        piece.root.scale.setScalar(1 - easeIn(t * 2));
        piece.root.rotation.y = (piece.root.userData.facing as number) + t * 2 * Math.PI;
      } else {
        piece.root.visible = false;
        into.root.visible = true;
        into.root.scale.setScalar(easeOut((t - 0.5) * 2));
      }
    },
    () => {
      piece.root.visible = false;
      piece.root.scale.setScalar(1);
      piece.root.rotation.y = piece.root.userData.facing as number;
      into.root.visible = true;
      into.root.scale.setScalar(1);
    },
  );
}
