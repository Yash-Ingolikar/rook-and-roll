/**
 * Shared shapes and colours for the Warriors set. Every piece is built from these few geometries
 * and materials, created once, so 32 pieces cost little memory and draw fast.
 */
import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three';
import type { Color } from '@rook-and-roll/engine';

/** White army: ivory and gold. Black army: charcoal and red. */
export const PALETTE: Record<Color, { main: string; trim: string; cloth: string; horse: string }> = {
  w: { main: '#f3ead7', trim: '#d4a72c', cloth: '#e7d8b4', horse: '#efe6d2' },
  b: { main: '#2f2f35', trim: '#c0392b', cloth: '#45454d', horse: '#3a3a42' },
};

const SHARED = { skin: '#f1c27d', metal: '#c3cad2', wood: '#8b5a2b', dark: '#4a3b30', iron: '#55595f' };

type Tone = keyof (typeof PALETTE)['w'] | keyof typeof SHARED;

const materials = new Map<string, MeshStandardMaterial>();

/** The flat-shaded material for one colour, shared by every piece. */
export function mat(color: Color, tone: Tone): Material {
  const hex = tone in SHARED ? SHARED[tone as keyof typeof SHARED] : PALETTE[color][tone as keyof (typeof PALETTE)['w']];
  let m = materials.get(hex);
  if (!m) {
    m = new MeshStandardMaterial({ color: hex, flatShading: true, roughness: 0.75, metalness: tone === 'metal' ? 0.3 : 0 });
    materials.set(hex, m);
  }
  return m;
}

/** Unit shapes, scaled per use. Low segment counts keep the whole army small. */
export const GEO = {
  box: new BoxGeometry(1, 1, 1),
  cyl: new CylinderGeometry(1, 1, 1, 8),
  /** Narrower at the top: torsos, gowns. */
  taper: new CylinderGeometry(0.75, 1, 1, 8),
  cone: new ConeGeometry(1, 1, 8),
  sphere: new SphereGeometry(1, 8, 6),
  /** Half a ring: the bow. */
  arc: new TorusGeometry(1, 0.06, 4, 10, Math.PI),
} satisfies Record<string, BufferGeometry>;

interface Place {
  at?: [number, number, number];
  size?: [number, number, number];
  rot?: [number, number, number];
}

/** One mesh of a shape, colour, position, size and rotation. */
export function mesh(geo: BufferGeometry, material: Material, { at = [0, 0, 0], size = [1, 1, 1], rot = [0, 0, 0] }: Place): Mesh {
  const m = new Mesh(geo, material);
  m.position.set(...at);
  m.scale.set(...size);
  m.rotation.set(...rot);
  m.castShadow = true;
  return m;
}

/** An empty group at a point, used as a pivot (shoulders, wheels). */
export function pivot(at: [number, number, number], ...children: Object3D[]): Group {
  const g = new Group();
  g.position.set(...at);
  if (children.length) g.add(...children);
  return g;
}
