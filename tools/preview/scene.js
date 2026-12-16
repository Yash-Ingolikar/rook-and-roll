import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const W = 1280, H = 720;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W, H); renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1d2026);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;
scene.fog = new THREE.Fog(0x1d2026, 12, 26);
const camera = new THREE.PerspectiveCamera(38, W / H, 0.1, 100);
scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x3a2614, 1.1));
const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
sun.position.set(4, 9, 5); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5 });
sun.shadow.bias = -0.0005; scene.add(sun);
const rim = new THREE.DirectionalLight(0x9fb8ff, 0.8); rim.position.set(-5, 4, -6); scene.add(rim);

// Board: a 6x6 corner of a wooden chess board.
const board = new THREE.Group(); scene.add(board);
for (let x = -3; x < 3; x++) for (let z = -3; z < 3; z++) {
  const light = (x + z) % 2 === 0;
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 0.12, 1),
    new THREE.MeshStandardMaterial({ color: light ? 0xd9b98c : 0x7a4a26, roughness: 0.55 }));
  m.position.set(x + 0.5, -0.06, z + 0.5); m.receiveShadow = true; board.add(m);
}
const table = new THREE.Mesh(new THREE.BoxGeometry(7, 0.3, 7), new THREE.MeshStandardMaterial({ color: 0x3b2413, roughness: 0.7 }));
table.position.y = -0.27; table.receiveShadow = true; board.add(table);
const sq = (x, z) => new THREE.Vector3(x + 0.5, 0, z + 0.5);

// ---------- effects ----------
function glowTex(inner, outer) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, inner); gr.addColorStop(1, outer); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const FIRE = glowTex('rgba(255,240,180,1)', 'rgba(255,80,0,0)');
const SMOKE = glowTex('rgba(150,140,130,0.9)', 'rgba(90,85,80,0)');
const DUST = glowTex('rgba(200,175,140,0.8)', 'rgba(160,130,100,0)');
const particles = [];
function puff(tex, pos, { n = 10, speed = 1, size = 0.4, life = 1, up = 0.6, additive = false, grow = 2 } = {}, rnd) {
  for (let i = 0; i < n; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
    s.position.copy(pos); s.scale.setScalar(size);
    const a = rnd() * Math.PI * 2, e = rnd();
    s.userData = { v: new THREE.Vector3(Math.cos(a) * speed * (0.4 + e), up * (0.5 + rnd()), Math.sin(a) * speed * (0.4 + e)), age: 0, life: life * (0.7 + 0.6 * rnd()), size, grow };
    scene.add(s); particles.push(s);
  }
}
function stepParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i], u = p.userData; u.age += dt;
    p.position.addScaledVector(u.v, dt); u.v.multiplyScalar(1 - 1.5 * dt);
    const k = u.age / u.life; p.scale.setScalar(u.size * (1 + u.grow * k)); p.material.opacity = Math.max(0, 1 - k);
    if (k >= 1) { scene.remove(p); particles.splice(i, 1); }
  }
}
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// ---------- loading + side colours ----------
const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
const [soldierG, cannonG] = await Promise.all(['soldier.glb', 'cannon.glb'].map(u => loader.loadAsync(u)));
const SIDES = {
  white: { accent: 0xd8a93a, tabard: 0xeee6d2, steel: 0x9aa0a8, bronze: 0xc08a3e },
  black: { accent: 0xb3261e, tabard: 0x2a2a2e, steel: 0x23252b, bronze: 0x3a3d45 },
};
function tint(root, side) {
  root.traverse(o => {
    if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = true;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    o.material = ms.map(m => { const c = m.clone(); const k = SIDES[side][m.name === 'darksteel' ? 'steel' : m.name];
      if (k !== undefined) c.color.setHex(m.name === 'darksteel' ? (k & 0xfefefe) >> 1 : k); return c; });
    if (o.material.length === 1) o.material = o.material[0];
  });
}
function makeSoldier(side) {
  const root = SkeletonUtils.clone(soldierG.scene); tint(root, side);
  root.scale.setScalar(0.5);
  const mixer = new THREE.AnimationMixer(root);
  const act = {}; for (const c of soldierG.animations) act[c.name] = mixer.clipAction(c);
  for (const k of ['attack', 'death', 'hit', 'salute', 'kneel']) { act[k].setLoop(THREE.LoopOnce); act[k].clampWhenFinished = true; }
  let cur = act.idle; cur.play();
  const play = (name, fade = 0.2, speed = 1) => { const n = act[name]; n.reset(); n.timeScale = speed; n.play(); if (cur !== n) cur.crossFadeTo(n, fade, false); cur = n; };
  scene.add(root);
  return { root, mixer, play, act };
}
function makeCannon(side) {
  const root = cannonG.scene.clone(true); tint(root, side);
  root.scale.setScalar(1.0); scene.add(root);
  const wheels = []; root.traverse(o => { if (/^wheel_/.test(o.name)) wheels.push(o); });
  const parts = []; root.traverse(o => { if (o.parent && o.parent.name === 'cannon') parts.push(o); });
  return { root, wheels, parts };
}
const face = (obj, target) => { const d = target.clone().sub(obj.position); obj.rotation.y = Math.atan2(d.x, d.z); };
const ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

// ---------- scene script ----------
const events = [];          // [time, fn] fired once
const updates = [];         // fn(t, dt) every frame
const at = (t, fn) => events.push([t, fn]);

// Scene 1 (0-6.5s): the White cannon rolls up and fires a fireball at the Black pawn.
// Scene 2 (6.5-13s): a White pawn charges the Black cannon and the cannon shatters.
const cW = makeCannon('white'); cW.root.position.copy(sq(-1, 2)); cW.root.rotation.y = Math.PI;
const pB = makeSoldier('black'); pB.root.position.copy(sq(-1, -2)); face(pB.root, sq(-1, 2));
const pW = makeSoldier('white'); pW.root.position.copy(sq(1, 1)); pW.root.rotation.y = Math.PI; pW.root.visible = true;
const cB = makeCannon('black'); cB.root.position.copy(sq(0, -1)); cB.root.visible = true;

// 1a. cannon rolls from (−1,2) to (−1,1): wheels spin with distance travelled
updates.push((t) => {
  if (t > 0.6 && t < 1.8) {
    const k = ease((t - 0.6) / 1.2); const z = THREE.MathUtils.lerp(2.5, 1.5, k);
    cW.root.position.z = z; for (const w of cW.wheels) w.rotation.x = -(2.5 - z) / 0.17;
  }
});
// 1b. recoil + muzzle flash + fireball arc to the pawn
let ball = null;
at(2.1, () => {
  const muzzle = cW.root.position.clone().add(new THREE.Vector3(0, 0.38, -0.45));
  puff(FIRE, muzzle, { n: 14, speed: 1.2, size: 0.35, life: 0.35, additive: true, up: 0.3 }, rnd);
  puff(SMOKE, muzzle, { n: 10, speed: 0.6, size: 0.3, life: 1.2, up: 0.2 }, rnd);
  ball = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffd27a }));
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: FIRE, blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.scale.setScalar(0.6); ball.add(glow); scene.add(ball);
  const light = new THREE.PointLight(0xff8a30, 6, 4); ball.add(light);
  ball.userData = { from: muzzle, to: pB.root.position.clone().add(new THREE.Vector3(0, 0.55, 0)), t0: 2.1 };
});
updates.push((t) => {
  if (t > 2.1 && t < 2.1 + 0.1) cW.root.position.z = 1.5 + Math.sin((t - 2.1) / 0.1 * Math.PI) * 0.12;
  if (ball && ball.parent) {
    const k = Math.min(1, (t - ball.userData.t0) / 0.75);
    ball.position.lerpVectors(ball.userData.from, ball.userData.to, k); ball.position.y += Math.sin(k * Math.PI) * 0.9;
    if (Math.floor(t * 30) % 2 === 0) puff(FIRE, ball.position, { n: 2, speed: 0.1, size: 0.25, life: 0.3, additive: true, up: 0.1 }, rnd);
    if (k >= 1) {
      scene.remove(ball);
      puff(FIRE, ball.position, { n: 30, speed: 2.2, size: 0.5, life: 0.5, additive: true }, rnd);
      puff(SMOKE, ball.position, { n: 16, speed: 1, size: 0.5, life: 1.8 }, rnd);
      pB.play('hit', 0.05);
    }
  }
});
at(3.2, () => pB.play('death', 0.15));
// 1c. the dead pawn sinks into the board in a puff of dust; cannon rolls onto its square
updates.push((t) => {
  if (t > 4.8 && t < 5.6) pB.root.position.y = -0.9 * ease((t - 4.8) / 0.8);
  if (t > 4.6 && t < 6.0) { const k = ease((t - 4.6) / 1.4); const z = THREE.MathUtils.lerp(1.5, -1.5, k);
    cW.root.position.z = z; for (const w of cW.wheels) w.rotation.x = -(2.5 - z) / 0.17; }
});
at(4.8, () => puff(DUST, pB.root.position.clone().add(new THREE.Vector3(0, 0.1, 0)), { n: 14, speed: 0.9, size: 0.45, life: 1.2, up: 0.3 }, rnd));
at(5.7, () => { pB.root.visible = false; });

// Scene 2: White pawn at (1,1) captures the Black cannon at (0,-1)... a pawn captures one step diagonally,
// so place the cannon one diagonal away.
cB.root.position.copy(sq(0, 0)); cB.root.rotation.y = 0;
pW.root.position.copy(sq(1, 1)); face(pW.root, sq(0, 0));
const S2 = 6.6;
at(S2 + 0.0, () => pW.play('run', 0.25));
updates.push((t) => {
  if (t > S2 && t < S2 + 0.75) { const k = (t - S2) / 0.75; pW.root.position.lerpVectors(sq(1, 1), sq(0.45, 0.45), k); }
});
at(S2 + 0.75, () => pW.play('attack', 0.12, 1.25));
let shattered = false;
updates.push((t, dt) => {
  if (!shattered && t > S2 + 1.35) {
    shattered = true;
    puff(FIRE, cB.root.position.clone().add(new THREE.Vector3(0, 0.3, 0)), { n: 22, speed: 2, size: 0.5, life: 0.45, additive: true }, rnd);
    puff(SMOKE, cB.root.position.clone().add(new THREE.Vector3(0, 0.3, 0)), { n: 18, speed: 1.2, size: 0.5, life: 2 }, rnd);
    for (const p of cB.parts) {
      const wp = new THREE.Vector3(); p.getWorldPosition(wp);
      const dir = wp.clone().sub(cB.root.position); dir.y = 0; dir.normalize();
      p.userData.v = new THREE.Vector3(dir.x * (0.5 + rnd() * 0.8), 1.8 + rnd() * 1.6, dir.z * (0.5 + rnd() * 0.8));
      p.userData.w = new THREE.Vector3(rnd() * 8 - 4, rnd() * 8 - 4, rnd() * 8 - 4);
    }
  }
  if (shattered) for (const p of cB.parts) {
    const u = p.userData; if (!u.v) continue;
    u.v.y -= 9.8 * dt; p.position.addScaledVector(u.v, dt);
    p.rotation.x += u.w.x * dt; p.rotation.y += u.w.y * dt; p.rotation.z += u.w.z * dt;
    if (p.position.y < 0.02) { p.position.y = 0.02; u.v.y *= -0.35; u.v.x *= 0.6; u.v.z *= 0.6; u.w.multiplyScalar(0.6); }
  }
  if (t > S2 + 4.2 && t < S2 + 5) cB.root.position.y = -0.6 * ease((t - S2 - 4.2) / 0.8);
});
at(S2 + 2.4, () => pW.play('walk', 0.3));
updates.push((t) => { if (t > S2 + 2.4 && t < S2 + 3.4) { const k = (t - S2 - 2.4); pW.root.position.lerpVectors(sq(0.45, 0.45), sq(0, 0), k); } });
at(S2 + 3.4, () => { pW.root.rotation.y = Math.PI; pW.play('salute', 0.3); });

// camera: slow orbit, framed on the action of each scene
updates.push((t) => {
  const s1 = t < S2;
  const focus = s1 ? new THREE.Vector3(-0.5, 0.3, 0.2) : new THREE.Vector3(0.7, 0.3, 0.7);
  const a = (s1 ? -0.9 : 2.0) + (s1 ? t : t - S2) * 0.06;
  camera.position.set(focus.x + Math.sin(a) * 3.4, 1.7, focus.z + Math.cos(a) * 3.4);
  camera.lookAt(focus);
});

let T = 0;
window.DURATION = S2 + 5.4;
window.step = (dt) => {
  T += dt;
  for (const e of events) if (!e.done && T >= e[0]) { e.done = true; e[1](); }
  for (const u of updates) u(T, dt);
  for (const s of [pB, pW]) s.mixer.update(dt);
  stepParticles(dt);
  renderer.render(scene, camera);
};
window.frame = () => renderer.domElement.toDataURL('image/jpeg', 0.9);
window.READY = true;
