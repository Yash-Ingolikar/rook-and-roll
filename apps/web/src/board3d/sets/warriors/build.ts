/**
 * The Warriors models, built from simple shapes. Each model faces +z in its own space; `buildWarrior`
 * turns it to face the enemy (White looks towards -z, Black towards +z).
 *
 * Sizes are in squares (1 = one square), before `PIECE_SCALE`. Every piece stands on a coloured disc
 * so the armies are easy to tell apart from any angle. Heights after scaling: Swordsman ~0.75,
 * Cannon ~0.97, Archer ~0.87, Horseman ~0.89, Queen ~0.99, King ~1.09.
 */
import { Group, type Object3D } from 'three';
import type { Color, Kind } from '@rook-and-roll/engine';
import type { PieceModel } from '../types';
import { GEO, mat, mesh, pivot } from './parts';

type Parts = Record<string, Object3D>;

/** The coloured stand under every piece. */
const base = (c: Color) => mesh(GEO.cyl, mat(c, 'trim'), { at: [0, 0.02, 0], size: [0.3, 0.04, 0.3] });

/**
 * A person: legs (or a long robe), torso, head and two arms on shoulder pivots. The right arm is
 * the weapon arm (`parts.arm`), the left one `parts.offArm`. Returns the figure at scale 1.
 */
function person(c: Color, { robe = false, legs = true } = {}): { group: Group; parts: Parts } {
  const group = new Group();
  if (robe) {
    group.add(mesh(GEO.taper, mat(c, 'main'), { at: [0, 0.26, 0], size: [0.16, 0.44, 0.17] }));
  } else {
    if (legs)
      for (const x of [-0.05, 0.05]) group.add(mesh(GEO.box, mat(c, 'cloth'), { at: [x, 0.14, 0], size: [0.065, 0.2, 0.08] }));
    group.add(mesh(GEO.taper, mat(c, 'main'), { at: [0, 0.36, 0], size: [0.12, 0.24, 0.12] }));
    group.add(mesh(GEO.cyl, mat(c, 'trim'), { at: [0, 0.26, 0], size: [0.125, 0.03, 0.125] }));
  }
  const head = mesh(GEO.sphere, mat(c, 'skin'), { at: [0, 0.56, 0], size: [0.08, 0.085, 0.08] });
  const armMesh = () => mesh(GEO.box, mat(c, 'main'), { at: [0, -0.1, 0], size: [0.05, 0.2, 0.055] });
  const hand = () => mesh(GEO.sphere, mat(c, 'skin'), { at: [0, -0.21, 0], size: [0.03, 0.03, 0.03] });
  const offArm = pivot([-0.14, 0.46, 0], armMesh(), hand());
  const arm = pivot([0.14, 0.46, 0], armMesh(), hand());
  group.add(head, offArm, arm);
  return { group, parts: { head, arm, offArm } };
}

const sword = (c: Color) => {
  const g = pivot(
    [0, -0.21, 0],
    mesh(GEO.box, mat(c, 'metal'), { at: [0, 0.16, 0], size: [0.025, 0.26, 0.045] }),
    mesh(GEO.box, mat(c, 'trim'), { at: [0, 0.03, 0], size: [0.1, 0.02, 0.03] }),
    mesh(GEO.box, mat(c, 'dark'), { at: [0, -0.02, 0], size: [0.022, 0.06, 0.022] }),
  );
  g.rotation.x = Math.PI / 2; // blade points forward
  return g;
};

/** A crown on a head at scale 1: a band and five points. */
function crown(c: Color, tall: boolean): Group {
  const h = tall ? 0.07 : 0.045;
  const g = pivot([0, 0.64, 0], mesh(GEO.cyl, mat(c, 'trim'), { at: [0, h / 2, 0], size: [0.075, h, 0.075] }));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const ph = tall ? 0.07 : 0.045;
    g.add(mesh(GEO.cone, mat(c, 'trim'), { at: [Math.sin(a) * 0.062, h + ph / 2, Math.cos(a) * 0.062], size: [0.018, ph, 0.018] }));
  }
  return g;
}

function swordsman(c: Color) {
  const { group, parts } = person(c);
  const helmet = mesh(GEO.sphere, mat(c, 'metal'), { at: [0, 0.59, 0], size: [0.088, 0.065, 0.088] });
  const crest = mesh(GEO.box, mat(c, 'trim'), { at: [0, 0.66, -0.01], size: [0.02, 0.04, 0.1] });
  const weapon = sword(c);
  parts.arm.add(weapon);
  const shield = mesh(GEO.box, mat(c, 'trim'), { at: [-0.04, -0.13, 0.03], size: [0.02, 0.17, 0.14] });
  parts.offArm.add(shield);
  group.add(helmet, crest);
  group.scale.setScalar(0.88);
  return { body: group, parts: { ...parts, weapon, shield, helmet } };
}

function archer(c: Color) {
  const { group, parts } = person(c);
  const hood = mesh(GEO.cone, mat(c, 'cloth'), { at: [0, 0.65, -0.01], size: [0.095, 0.14, 0.095] });
  const bow = pivot(
    [0, -0.21, 0.02],
    mesh(GEO.arc, mat(c, 'wood'), { size: [0.2, 0.2, 0.2], rot: [0, -Math.PI / 2, -Math.PI / 2] }),
    mesh(GEO.box, mat(c, 'metal'), { size: [0.004, 0.4, 0.004] }),
  );
  parts.offArm.add(bow);
  parts.offArm.rotation.x = -0.9; // bow held out in front
  const quiver = mesh(GEO.cyl, mat(c, 'wood'), { at: [0.06, 0.42, -0.1], size: [0.04, 0.22, 0.04], rot: [0.3, 0, 0.2] });
  group.add(hood, quiver);
  group.scale.setScalar(0.97);
  return { body: group, parts: { ...parts, bow, weapon: bow, hood } };
}

function queen(c: Color) {
  const { group, parts } = person(c, { robe: true });
  const crownGroup = crown(c, false);
  const weapon = pivot(
    [0, -0.06, 0],
    mesh(GEO.cyl, mat(c, 'wood'), { size: [0.015, 0.5, 0.015] }),
    mesh(GEO.sphere, mat(c, 'trim'), { at: [0, 0.27, 0], size: [0.04, 0.04, 0.04] }),
  );
  parts.arm.add(weapon);
  const hair = mesh(GEO.sphere, mat(c, 'trim'), { at: [0, 0.54, -0.04], size: [0.085, 0.1, 0.07] });
  group.add(crownGroup, hair);
  group.scale.setScalar(1.08);
  return { body: group, parts: { ...parts, crown: crownGroup, weapon } };
}

function king(c: Color) {
  const { group, parts } = person(c, { robe: true });
  const crownGroup = crown(c, true);
  const weapon = sword(c);
  parts.arm.add(weapon);
  const cape = mesh(GEO.box, mat(c, 'trim'), { at: [0, 0.29, -0.12], size: [0.24, 0.38, 0.02], rot: [0.12, 0, 0] });
  const beard = mesh(GEO.cone, mat(c, 'cloth'), { at: [0, 0.49, 0.06], size: [0.05, 0.08, 0.03], rot: [Math.PI, 0, 0] });
  group.add(crownGroup, cape, beard);
  group.scale.setScalar(1.12);
  return { body: group, parts: { ...parts, crown: crownGroup, weapon } };
}

function horseman(c: Color) {
  const horse = new Group();
  const coat = mat(c, 'horse');
  horse.add(mesh(GEO.box, coat, { at: [0, 0.3, 0], size: [0.16, 0.16, 0.38] }));
  for (const x of [-0.055, 0.055]) for (const z of [-0.13, 0.13]) horse.add(mesh(GEO.box, coat, { at: [x, 0.13, z], size: [0.05, 0.23, 0.05] }));
  horse.add(mesh(GEO.box, coat, { at: [0, 0.42, 0.17], size: [0.08, 0.2, 0.09], rot: [0.5, 0, 0] }));
  horse.add(mesh(GEO.box, coat, { at: [0, 0.5, 0.25], size: [0.08, 0.09, 0.17] }));
  horse.add(mesh(GEO.box, mat(c, 'dark'), { at: [0, 0.5, 0.15], size: [0.03, 0.12, 0.1] })); // mane
  horse.add(mesh(GEO.cone, mat(c, 'dark'), { at: [0, 0.28, -0.22], size: [0.03, 0.16, 0.03], rot: [-2.4, 0, 0] })); // tail
  horse.add(mesh(GEO.box, mat(c, 'trim'), { at: [0, 0.39, -0.02], size: [0.18, 0.04, 0.2] })); // saddle cloth

  const rider = person(c, { legs: false });
  const helmet = mesh(GEO.sphere, mat(c, 'metal'), { at: [0, 0.59, 0], size: [0.088, 0.065, 0.088] });
  const plume = mesh(GEO.cone, mat(c, 'trim'), { at: [0, 0.68, -0.02], size: [0.03, 0.08, 0.03] });
  rider.group.add(helmet, plume);
  const weapon = pivot([0, -0.21, 0], mesh(GEO.cone, mat(c, 'metal'), { at: [0, 0, 0.22], size: [0.03, 0.5, 0.03], rot: [Math.PI / 2, 0, 0] }));
  rider.parts.arm.add(weapon);
  rider.group.scale.setScalar(0.66);
  rider.group.position.y = 0.24;

  const body = new Group();
  body.add(horse, rider.group);
  return { body, parts: { ...rider.parts, horse, rider: rider.group, weapon } };
}

function cannon(c: Color) {
  const body = new Group();
  body.add(mesh(GEO.box, mat(c, 'main'), { at: [0, 0.15, -0.04], size: [0.2, 0.1, 0.34] }));
  const wheels: Object3D[] = [];
  for (const x of [-0.14, 0.14]) {
    const w = pivot([x, 0.14, -0.02], mesh(GEO.cyl, mat(c, 'wood'), { size: [0.13, 0.05, 0.13], rot: [0, 0, Math.PI / 2] }));
    w.add(mesh(GEO.cyl, mat(c, 'trim'), { size: [0.04, 0.06, 0.04], rot: [0, 0, Math.PI / 2] }));
    wheels.push(w);
    body.add(w);
  }
  const barrel = pivot(
    [0, 0.25, -0.02],
    mesh(GEO.cyl, mat(c, 'iron'), { at: [0, 0, 0.12], size: [0.065, 0.42, 0.065], rot: [Math.PI / 2, 0, 0] }),
    mesh(GEO.cyl, mat(c, 'trim'), { at: [0, 0, 0.32], size: [0.08, 0.04, 0.08], rot: [Math.PI / 2, 0, 0] }),
    mesh(GEO.sphere, mat(c, 'iron'), { at: [0, 0, -0.1], size: [0.07, 0.07, 0.07] }),
  );
  barrel.rotation.x = -0.3; // muzzle tilted up
  body.add(barrel);
  // A pennant on a pole, so the cannon reads as part of its army from far away.
  body.add(mesh(GEO.cyl, mat(c, 'wood'), { at: [-0.09, 0.37, -0.17], size: [0.012, 0.5, 0.012] }));
  body.add(mesh(GEO.box, mat(c, 'trim'), { at: [-0.03, 0.57, -0.17], size: [0.11, 0.08, 0.01] }));
  body.scale.setScalar(1.25);
  return { body, parts: { barrel, weapon: barrel, wheelL: wheels[0], wheelR: wheels[1] } };
}

const BUILDERS: Record<Kind, (c: Color) => { body: Group; parts: Parts }> = {
  p: swordsman,
  b: archer,
  r: cannon,
  n: horseman,
  q: queen,
  k: king,
};

/** Overall size of every piece. */
export const PIECE_SCALE = 1.25;

/** Which way each army faces (rotation about y): White looks towards -z, Black towards +z. */
export const FACING: Record<Color, number> = { w: Math.PI, b: 0 };

export function buildWarrior(kind: Kind, color: Color): PieceModel {
  const { body, parts } = BUILDERS[kind](color);
  const root = new Group();
  // Everything is drawn a quarter bigger than the sizes above, so pieces read well on a phone.
  const holder = new Group();
  holder.scale.setScalar(PIECE_SCALE);
  holder.add(base(color), body);
  root.add(holder);
  root.rotation.y = FACING[color];
  root.userData.facing = FACING[color];
  return { root, parts: { ...parts, body }, kind, color };
}
