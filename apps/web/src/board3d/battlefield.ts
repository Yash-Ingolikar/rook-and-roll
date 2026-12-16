/**
 * Medieval battlefield around the 3D board: stone board, castle walls and towers,
* torches, side banners, dusk sky. Everything procedural (no downloads). `light` adds two
 * flickering torch lights (off on low quality).
 */
import * as THREE from 'three';

export interface Battlefield {
  root: THREE.Group;
  sky: THREE.Texture;
  update(t: number): void;
  /** Free its geometry, materials and textures (when the scene is rebuilt). */
  dispose(): void;
}

function noiseTex(w: number, h: number, base: string, spread: number, seed = 1, grain = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!;
  let s = seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < w * h * 0.06 * grain; i++) {
    const v = (r() - 0.5) * spread; g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`;
    const sz = 1 + r() * 3 * grain; g.fillRect(r() * w, r() * h, sz, sz);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function stoneBlocksTex(seed: number) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!;
  let s = seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.fillStyle = '#3c3a36'; g.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++) for (let col = -1; col < 5; col++) {
    const x = col * 64 + (row % 2) * 32, y = row * 32; const l = 95 + r() * 40;
    g.fillStyle = `rgb(${l},${l * 0.96},${l * 0.9})`; g.fillRect(x + 2, y + 2, 60, 28);
  }
  for (let i = 0; i < 4000; i++) { const v = (r() - 0.5) * 0.25; g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`; g.fillRect(r() * 256, r() * 256, 2, 2); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function skyTex(time: TimeOfDay) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, 0, 256);
  if (time === 'day') { gr.addColorStop(0, '#4f8fd6'); gr.addColorStop(0.6, '#9cc8ee'); gr.addColorStop(0.85, '#dcecf6'); gr.addColorStop(1, '#a9b98a'); }
  else { gr.addColorStop(0, '#1b2238'); gr.addColorStop(0.45, '#4a3a4a'); gr.addColorStop(0.7, '#b0603a'); gr.addColorStop(0.85, '#e3a05a'); gr.addColorStop(1, '#3a2a22'); }
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function glowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 40, 0, 32, 40, 30); gr.addColorStop(0, 'rgba(255,240,190,1)'); gr.addColorStop(0.4, 'rgba(255,140,30,0.8)'); gr.addColorStop(1, 'rgba(255,60,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}

/** The file and rank (0-7) of the board tile centred at (x, z), and whether it is a light square (a1 is dark). */
export function tileSquare(x: number, z: number): { file: number; rank: number; light: boolean } {
  const file = Math.round(x + 3.5);
  const rank = Math.round(3.5 - z);
  return { file, rank, light: (file + rank) % 2 === 1 };
}

/** Bright day (the default) or dusk with torchlight. */
export type TimeOfDay = 'day' | 'dusk';

export function buildBattlefield({
  sides = { white: 0xd8a93a, black: 0xb3261e },
  light = true,
  time = 'day' as TimeOfDay,
} = {}): Battlefield {
  const day = time === 'day';
  const root = new THREE.Group();
  const updates: ((t: number) => void)[] = [];

  // --- Board: 8x8 stone flags, sandstone and slate, each a little different ---
  const sand = noiseTex(128, 128, '#cbb58e', 0.22, 3), slate = noiseTex(128, 128, '#4b4c50', 0.25, 9);
  const tileGeo = new THREE.BoxGeometry(0.97, 0.16, 0.97);
  let s = 11; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const tiles = new THREE.Group();
  for (let f = 0; f < 8; f++) for (let k = 0; k < 8; k++) {
    const lightSq = tileSquare(f - 3.5, k - 3.5).light;
    const m = new THREE.MeshStandardMaterial({ map: lightSq ? sand : slate, roughness: 0.85,
      color: new THREE.Color().setHSL(0, 0, (lightSq ? 0.66 : 0.8) + r() * 0.1) });
    const t = new THREE.Mesh(tileGeo, m);
    t.position.set(f - 3.5, -0.08 - r() * 0.008, k - 3.5); t.receiveShadow = true; tiles.add(t);
  }
  root.add(tiles);
  // grout bed + stone rim with corner pillars
  const rimTex = stoneBlocksTex(5); rimTex.repeat.set(4, 0.5);
  const rimMat = new THREE.MeshStandardMaterial({ map: rimTex, roughness: 0.9 });
  const bed = new THREE.Mesh(new THREE.BoxGeometry(8.1, 0.18, 8.1), new THREE.MeshStandardMaterial({ color: 0x24211d, roughness: 1 }));
  bed.position.y = -0.1; bed.receiveShadow = true; root.add(bed);
  for (const [x, z, w, d] of [[0, 4.4, 9.4, 0.7], [0, -4.4, 9.4, 0.7], [4.4, 0, 0.7, 8.1], [-4.4, 0, 0.7, 8.1]]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.34, d), rimMat); b.position.set(x, -0.02, z); b.castShadow = b.receiveShadow = true; root.add(b);
  }
  // --- Ground: trampled earth with grass patches ---
  const dirt = noiseTex(256, 256, day ? '#6f7a3c' : '#4a3a26', 0.35, 21, 2); dirt.repeat.set(10, 10);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 48), new THREE.MeshStandardMaterial({ map: dirt, roughness: 1, color: day ? 0xb8c08a : 0x8a7a5a }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.19; ground.receiveShadow = true; root.add(ground);

  // --- Castle walls with towers on each army's side ---
  const wallTex = stoneBlocksTex(13); wallTex.repeat.set(6, 2);
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.95, color: day ? 0xe4dccf : 0xb8b0a4 });
  const roofMat = (c: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 });
  function castle(z: number, facing: number, sideColor: number) {
    const g = new THREE.Group(); g.position.z = z; g.rotation.y = facing;
    const wall = new THREE.Mesh(new THREE.BoxGeometry(16, 2.6, 0.9), wallMat); wall.position.y = 1.1; g.add(wall);
    for (let x = -7.6; x <= 7.6; x += 0.8) {             // crenellations
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 0.95), wallMat); m.position.set(x, 2.62, 0); g.add(m);
    }
    const gate = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.95, 24, 1, false, 0, Math.PI), new THREE.MeshStandardMaterial({ color: 0x24170e, roughness: 0.9 }));
    gate.rotation.z = Math.PI / 2; gate.rotation.y = Math.PI / 2; gate.position.set(0, 0.9, 0.02); g.add(gate);
    const gateBox = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.9, 0.96), gate.material); gateBox.position.set(0, 0.45, 0); g.add(gateBox);
    for (const x of [-8.3, 8.3, -2.2, 2.2]) {
      const big = Math.abs(x) > 5; const rad = big ? 1.1 : 0.75, h = big ? 4.2 : 3.4;
      const tw = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * 1.08, h, 20), wallMat); tw.position.set(x, h / 2 - 0.2, 0); g.add(tw);
      for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2;
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.4, 0.3), wallMat); m.position.set(x + Math.cos(a) * rad, h - 0.05, Math.sin(a) * rad); m.rotation.y = -a; g.add(m); }
      if (big) { const roof = new THREE.Mesh(new THREE.ConeGeometry(rad * 1.2, 1.8, 20), roofMat(0x3b2a4a)); roof.position.set(x, h + 0.75, 0); g.add(roof); }
      // banner on a pole
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.6, 6), roofMat(0x2a1d12)); pole.position.set(x, h + (big ? 2.1 : 0.8), 0); g.add(pole);
      const flagGeo = new THREE.PlaneGeometry(0.9, 0.5, 12, 4); flagGeo.translate(0.45, 0, 0);
      const flag = new THREE.Mesh(flagGeo, new THREE.MeshStandardMaterial({ color: sideColor, side: THREE.DoubleSide, roughness: 0.8 }));
      flag.position.set(x + 0.03, h + (big ? 2.6 : 1.3), 0); g.add(flag);
      const base = (flagGeo.attributes.position.array as Float32Array).slice();
      updates.push((t: number) => { const p = flagGeo.attributes.position; for (let i = 0; i < p.count; i++) {
        const fx = base[i * 3]; p.setZ(i, Math.sin(fx * 5 - t * 4 + x) * 0.08 * fx); } p.needsUpdate = true; flagGeo.computeVertexNormals(); });
    }
    // hanging war banners on the wall face
    for (const x of [-5, 5]) {
      const bn = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.7), new THREE.MeshStandardMaterial({ color: sideColor, roughness: 0.85, side: THREE.DoubleSide }));
      bn.position.set(x, 1.5, 0.47); g.add(bn);
      const emblem = new THREE.Mesh(new THREE.CircleGeometry(0.25, 20), new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.6 }));
      emblem.position.set(x, 1.7, 0.48); g.add(emblem);
    }
    g.traverse(o => { if ((o as THREE.Mesh).isMesh) { o.castShadow = false; o.receiveShadow = true; } });
    root.add(g);
  }
  castle(-11, 0, sides.black);        // Black's castle behind rank 8 (-z)
  castle(11, Math.PI, sides.white);   // White's castle behind rank 1 (+z)
  // distant hills to close the horizon
  const hillMat = new THREE.MeshStandardMaterial({ color: day ? 0x5f7a3e : 0x2c2a26, roughness: 1 });
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + 0.3;
    const h = new THREE.Mesh(new THREE.SphereGeometry(8 + (i % 3) * 3, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), hillMat);
    h.scale.y = 0.35; h.position.set(Math.cos(a) * 30, -0.5, Math.sin(a) * 30); root.add(h); }

  // --- Torches on the board's corners: flame sprite + flicker ---
  const glow = glowTex(); const torchLights: THREE.PointLight[] = [];
  for (const [x, z] of [[-4.4, -4.4], [4.4, -4.4], [-4.4, 4.4], [4.4, 4.4]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 1.0, 10), rimMat); post.position.set(x, 0.35, z); post.castShadow = true; root.add(post);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.14, 0.2, 12), new THREE.MeshStandardMaterial({ color: 0x1c1c1e, metalness: 0.8, roughness: 0.4 }));
    bowl.position.set(x, 0.95, z); root.add(bowl);
    const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false }));
    flame.position.set(x, 1.25, z); flame.scale.set(0.6, 0.9, 1); root.add(flame);
    const phase = x * 1.7 + z;
    updates.push((t: number) => { const k = 1 + 0.12 * Math.sin(t * 13 + phase) + 0.08 * Math.sin(t * 7.3 + phase * 2); flame.scale.set(0.55 * k, 0.9 * k, 1); });
    if (light && !day && torchLights.length < 2 && (z > 0) === (x > 0)) {
      const pl = new THREE.PointLight(0xff9a40, 4, 7, 1.6); pl.position.set(x, 1.4, z); root.add(pl); torchLights.push(pl);
      updates.push((t: number) => { pl.intensity = 4 * (1 + 0.15 * Math.sin(t * 11 + phase)); });
    }
  }

  const sky = skyTex(time);
  const dispose = () => {
    const seen = new Set<{ dispose(): void }>();
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) seen.add(m.geometry);
      const mats = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : [];
      for (const mat of mats) {
        seen.add(mat);
        const map = (mat as THREE.MeshStandardMaterial).map;
        if (map) seen.add(map);
      }
    });
    seen.add(sky);
    for (const d of seen) d.dispose();
  };
  return { root, sky, update: (t) => { for (const u of updates) u(t); }, dispose };
}
