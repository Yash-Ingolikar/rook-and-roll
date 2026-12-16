/**
 * Effects for the Warriors set: fire, smoke, dust and sparks (sprites), flying projectiles
 * (arrow, potion, fireball) and loose debris that tumbles and settles on the board.
 *
 * Every effect object is marked `userData.fx = true` so the board's clean-up leaves it alone; the
 * set's `tick` advances and removes them. Textures are drawn on canvases (no image files).
 */
import {
  AdditiveBlending,
  CanvasTexture,
  Mesh,
  MeshBasicMaterial,
  NormalBlending,
  PointLight,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  Vector3,
  type Material,
  type Object3D,
  type Texture,
} from 'three';

const canMakeCanvas = typeof document !== 'undefined';

function glow(inner: string, outer: string): Texture | null {
  if (!canMakeCanvas) return null;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  if (!g) return null;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, inner);
  gr.addColorStop(1, outer);
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return new CanvasTexture(c);
}

let textures: Record<'fire' | 'smoke' | 'dust' | 'potion' | 'spark', Texture | null> | null = null;
function tex() {
  textures ??= {
    fire: glow('rgba(255,240,180,1)', 'rgba(255,80,0,0)'),
    smoke: glow('rgba(150,140,130,0.9)', 'rgba(90,85,80,0)'),
    dust: glow('rgba(215,195,160,0.85)', 'rgba(170,140,110,0)'),
    potion: glow('rgba(200,255,190,1)', 'rgba(40,220,80,0)'),
    spark: glow('rgba(255,255,230,1)', 'rgba(255,200,80,0)'),
  };
  return textures;
}

interface Live {
  obj: Object3D;
  /** Returns true when the effect is over (it is then removed). */
  step(dt: number): boolean;
}

/** All running effects of one board. */
export class Effects {
  private live: Live[] = [];
  private seed = 1;

  /** Deterministic random numbers, so tests and replays look the same. */
  rnd = () => ((this.seed = (this.seed * 16807) % 2147483647) / 2147483647);

  add(scene: Object3D, obj: Object3D, step: (dt: number) => boolean): void {
    obj.userData.fx = true;
    scene.add(obj);
    this.live.push({ obj, step });
  }

  tick(dt: number): void {
    if (this.lamp && this.lampAge < this.lampLife) {
      this.lampAge += dt;
      this.lamp.intensity = this.lampPower * Math.max(0, 1 - this.lampAge / this.lampLife);
    }
    for (let i = this.live.length - 1; i >= 0; i--) {
      const l = this.live[i];
      if (l.step(dt) || !l.obj.parent) {
        l.obj.parent?.remove(l.obj);
        dispose(l.obj);
        this.live.splice(i, 1);
      }
    }
  }

  /** Remove every effect at once (new game, undo). */
  clear(): void {
    if (this.lamp) this.lamp.intensity = 0;
    this.lampAge = Infinity;
    for (const l of this.live) {
      l.obj.parent?.remove(l.obj);
      dispose(l.obj);
    }
    this.live = [];
  }

  get count(): number {
    return this.live.length;
  }

  /** A burst of soft sprites (fire, smoke, dust...). */
  puff(scene: Object3D, kind: keyof ReturnType<typeof tex>, at: Vector3, o: PuffOptions = {}): void {
    const { n = 10, speed = 1, size = 0.35, life = 1, up = 0.6, grow = 2, additive = kind === 'fire' || kind === 'potion' || kind === 'spark', spread = 0 } = o;
    const map = tex()[kind];
    for (let i = 0; i < n; i++) {
      const s = new Sprite(new SpriteMaterial({ map, transparent: true, depthWrite: false, blending: additive ? AdditiveBlending : NormalBlending }));
      s.position.copy(at);
      if (spread) s.position.add(new Vector3((this.rnd() - 0.5) * spread, this.rnd() * spread, (this.rnd() - 0.5) * spread));
      s.scale.setScalar(size);
      const a = this.rnd() * Math.PI * 2;
      const e = 0.4 + this.rnd();
      const v = new Vector3(Math.cos(a) * speed * e, up * (0.5 + this.rnd()), Math.sin(a) * speed * e);
      const lifeSpan = life * (0.7 + 0.6 * this.rnd());
      let age = 0;
      this.add(scene, s, (dt) => {
        age += dt;
        s.position.addScaledVector(v, dt);
        v.multiplyScalar(Math.max(0, 1 - 1.5 * dt));
        const k = age / lifeSpan;
        s.scale.setScalar(size * (1 + grow * k));
        s.material.opacity = Math.max(0, 1 - k);
        return k >= 1;
      });
    }
  }

  /**
   * The one light flashes use. It stays in the scene (dark) for the board's whole life: adding and
   * removing a light makes three.js rebuild every material's shader, which froze the game for a
   * moment on every cannon shot and potion.
   */
  private lamp: PointLight | null = null;
  private lampAge = Infinity;
  private lampLife = 0;
  private lampPower = 0;

  /** Puts the flash light in the scene, dark. Call once when the board is set up. */
  prepare(scene: Object3D): void {
    if (!this.lamp) {
      this.lamp = new PointLight(0xff9a40, 0, 4, 1.5);
      this.lamp.userData.keep = true;
    }
    if (this.lamp.parent !== scene) scene.add(this.lamp);
  }

  /** A short flash of light (muzzle flash, explosion). */
  flash(scene: Object3D, at: Vector3, color = 0xff9a40, power = 6, seconds = 0.35): void {
    this.prepare(scene);
    const lamp = this.lamp!;
    lamp.color.setHex(color);
    lamp.position.copy(at);
    lamp.intensity = power;
    this.lampAge = 0;
    this.lampLife = seconds;
    this.lampPower = power;
  }

  /** Is a flash still fading? */
  get flashing(): boolean {
    return this.lampAge < this.lampLife;
  }

  /**
   * One of every kind of effect, out of sight, for the renderer to prepare its shaders and
   * textures before the first fight (so the first capture doesn't stutter).
   */
  samples(): Object3D[] {
    const out: Object3D[] = [];
    for (const kind of Object.keys(tex()) as (keyof ReturnType<typeof tex>)[]) {
      for (const additive of [false, true]) {
        const s = new Sprite(new SpriteMaterial({ map: tex()[kind], transparent: true, depthWrite: false, blending: additive ? AdditiveBlending : NormalBlending }));
        s.position.set(0, -20, 0);
        out.push(s);
      }
    }
    const ball = this.fireball();
    ball.position.set(0, -20, 0);
    out.push(ball);
    return out;
  }

  /**
   * Fly `obj` from `from` to `to` over `seconds`, arcing `height` up, pointing along its path if
   * `aim`. `trail` leaves sprites behind it. Calls `hit` on arrival and removes the object.
   */
  fly(scene: Object3D, obj: Object3D, from: Vector3, to: Vector3, o: FlyOptions): void {
    const { seconds, height = 0, aim = false, trail, hit } = o;
    let age = 0;
    let trailT = 0;
    const prev = from.clone();
    obj.position.copy(from);
    this.add(scene, obj, (dt) => {
      age += dt;
      const k = Math.min(1, age / seconds);
      prev.copy(obj.position);
      obj.position.lerpVectors(from, to, k);
      obj.position.y += Math.sin(k * Math.PI) * height;
      if (aim && k < 1) obj.lookAt(obj.position.clone().add(obj.position.clone().sub(prev)));
      trailT += dt;
      if (trail && trailT > 0.03) {
        trailT = 0;
        this.puff(scene, trail, obj.position, { n: 1, speed: 0.05, size: 0.18, life: 0.3, up: 0.05, grow: 1 });
      }
      if (k >= 1) {
        hit?.(obj.position.clone());
        return true;
      }
      return false;
    });
  }

  /**
   * Throw loose pieces: each flies out from `center`, tumbles, bounces on the board and lies there
   * until `linger` seconds have passed, then sinks away.
   */
  debris(scene: Object3D, parts: Object3D[], center: Vector3, o: { power?: number; linger?: number } = {}): void {
    const { power = 1, linger = 2.5 } = o;
    for (const part of parts) {
      const dir = part.position.clone().sub(center).setY(0);
      if (dir.lengthSq() < 1e-6) dir.set(this.rnd() - 0.5, 0, this.rnd() - 0.5);
      dir.normalize();
      const v = new Vector3(dir.x * (0.5 + this.rnd() * 0.8) * power, (1.6 + this.rnd() * 1.6) * power, dir.z * (0.5 + this.rnd() * 0.8) * power);
      const w = new Vector3(this.rnd() * 8 - 4, this.rnd() * 8 - 4, this.rnd() * 8 - 4);
      const floor = 0.03;
      let age = 0;
      this.add(scene, part, (dt) => {
        age += dt;
        if (age < linger) {
          v.y -= 9.8 * dt;
          part.position.addScaledVector(v, dt);
          part.rotation.x += w.x * dt;
          part.rotation.y += w.y * dt;
          part.rotation.z += w.z * dt;
          if (part.position.y < floor) {
            part.position.y = floor;
            v.set(v.x * 0.5, -v.y * 0.3, v.z * 0.5);
            w.multiplyScalar(0.5);
          }
          return false;
        }
        part.position.y -= dt * 0.5;
        return age > linger + 0.8;
      });
    }
  }

  fireball(): Mesh {
    const ball = new Mesh(new SphereGeometry(0.07, 12, 10), new MeshBasicMaterial({ color: 0xffd27a }));
    ball.userData.ownGeometry = true;
    const halo = new Sprite(new SpriteMaterial({ map: tex().fire, blending: AdditiveBlending, depthWrite: false, transparent: true }));
    halo.scale.setScalar(0.5);
    ball.add(halo);
    return ball;
  }
}

export interface PuffOptions {
  n?: number;
  speed?: number;
  size?: number;
  life?: number;
  up?: number;
  grow?: number;
  additive?: boolean;
  /** Start points spread over a box this big (for dust rising from a whole body). */
  spread?: number;
}

export interface FlyOptions {
  seconds: number;
  height?: number;
  aim?: boolean;
  trail?: 'fire' | 'smoke' | 'potion' | 'spark';
  hit?(at: Vector3): void;
}

/** Free geometries and materials of an effect (shared ones are left alone). */
function dispose(obj: Object3D): void {
  obj.traverse((o) => {
    if (o.userData.shared) return;
    const m = o as Mesh;
    if (o instanceof Sprite) (o.material as Material).dispose();
    else if (m.isMesh && o.userData.ownGeometry) {
      m.geometry?.dispose();
      (m.material as Material).dispose();
    }
  });
}
