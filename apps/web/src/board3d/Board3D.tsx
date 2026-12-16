/**
 * The 3D board: a medieval battlefield (stone board, castle walls, torches, dusk sky), highlights
 * matching the 2D board, the pieces of a piece set, and a camera you can turn. It takes the same
 * props as the 2D `Board` (plus a few of its own), so a page can show either. Loaded lazily:
 * three.js and the piece models are only downloaded here.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { CanvasTexture, Color as ThreeColor, Fog, Group, PMREMGenerator, Plane, Raycaster, SRGBColorSpace, Vector2, Vector3 } from 'three';
import type { Color } from '@rook-and-roll/engine';
import type { BoardProps } from '../components/Board';
import { FailSafe } from '../components/FailSafe';
import { useSceneGate } from '../game/sceneGate';
import { playSounds } from '../game/sounds';
import { loadSamples, playSample, stopSamples } from '../game/samples';
import { useSettings, type BoardTheme } from '../settings';
import { buildBattlefield } from './battlefield';
import { CameraRig, PORTRAIT_VIEW, startPosition, WIDE_VIEW, type StartView } from './CameraRig';
import { isTap, worldToSquare } from './coords';
import { Highlights } from './Highlights';
import { resolveQuality, thisDevice, type Quality } from './quality';
import { SceneRunner } from './runner';
import { DEFAULT_SET, PIECE_SETS, type PieceSet } from './sets';

export interface Board3DProps extends BoardProps {
  /** Piece set id; defaults to Warriors. */
  pieceSet?: string;
  /** Turn the camera to the player to move after each move (two people on one screen). */
  autoTurn: boolean;
  /** Very fast games (1+0): animations run at double speed. */
  fast: boolean;
  /** Changes when the player presses Reset view. */
  resetKey: number;
  /** WebGL failed (or the pieces couldn't load): the page shows the 2D board instead. */
  onWebGLError(): void;
}

/** Square markings that read on sandstone and slate in torchlight (the 2D themes are made for flat squares). */
const WAR_THEME: BoardTheme = {
  id: 'war',
  name: 'Battlefield',
  light: '#cbb58e',
  dark: '#4b4c50',
  lastMove: 'rgba(255, 196, 64, 0.45)',
  selected: 'rgba(255, 214, 102, 0.7)',
  outline: '#ffd666',
  hint: 'rgba(255, 244, 214, 0.42)',
  frame: '#6b6259',
};

const SIDE_COLOURS = { white: 0xf2ead8, black: 0x9e1820 };

/** Sky light and sun for each time of day. */
const LIGHTS = {
  day: { sky: '#eef6ff', ground: '#7d6e52', ambient: 1.5, color: '#fff6e6', intensity: 2.8, position: [-5, 11, 6] as [number, number, number] },
  dusk: { sky: '#ffe3c4', ground: '#3a2c22', ambient: 1.15, color: '#ffd9a8', intensity: 2.5, position: [-6, 9, 5] as [number, number, number] },
};

export default function Board3D(props: Board3DProps) {
  const quality3d = useSettings((s) => s.quality3d);
  const quality = useMemo(() => resolveQuality(quality3d, thisDevice()), [quality3d]);
  const [initialSide] = useState(props.orientation);
  const [supported] = useState(webglAvailable);
  const pieceSet = PIECE_SETS[props.pieceSet ?? DEFAULT_SET] ?? PIECE_SETS[DEFAULT_SET];
  // Phones (Low quality) get the lighter copy of the models: fewer triangles, smaller textures.
  const lite = quality.level === 'low';
  const want = `${pieceSet.id}:${lite ? 'lite' : 'full'}`;
  const [loaded, setLoaded] = useState<string | null>(pieceSet.load ? null : want);
  const { onWebGLError } = props;
  useEffect(() => {
    if (!supported) onWebGLError();
  }, [supported, onWebGLError]);
  // The models are fetched once per detail level; a failed download falls back to the flat board.
  useEffect(() => {
    if (!supported || !pieceSet.load) return setLoaded(want);
    let live = true;
    pieceSet.load({ lite }).then(
      () => live && setLoaded(want),
      () => live && onWebGLError(),
    );
    return () => {
      live = false;
    };
  }, [supported, pieceSet, lite, want, onWebGLError]);
  const box = useRef<HTMLDivElement>(null);
  const full = useFullscreen(box);
  // Phones held upright: a square board box seen more from above, so the pieces come out bigger.
  const [portrait] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.('(max-width: 640px) and (orientation: portrait)').matches);
  const view = portrait ? PORTRAIT_VIEW : WIDE_VIEW;
  if (!supported) return null;

  return (
    <div
      ref={box}
      className={`relative w-full touch-none select-none overflow-hidden bg-[#2a2420] ${full.on ? 'h-full' : `${portrait ? 'aspect-square' : 'aspect-[5/4]'} rounded-md shadow-lg`}`}
      role="grid"
      aria-label="3D chess board"
    >
      {loaded === want ? (
        <FailSafe onError={props.onWebGLError}>
        <Canvas
          key={quality.level}
          frameloop="demand"
          dpr={[1, quality.dpr]}
          shadows={quality.shadows}
          camera={{ fov: 38, position: startPosition(initialSide, view), near: 0.3, far: 90 }}
          onCreated={({ gl }) => {
            gl.domElement.addEventListener('webglcontextlost', () => props.onWebGLError(), { once: true });
          }}
        >
          <Scene {...props} set={pieceSet} quality={quality} view={view} />
        </Canvas>
        </FailSafe>
      ) : (
        <div className="absolute inset-0 flex items-center justify-center text-sm font-semibold text-stone-200">Calling the armies to the field…</div>
      )}
      {full.available && (
        <button
          type="button"
          onClick={full.toggle}
          aria-label={full.on ? 'Leave full screen' : 'Full screen'}
          title={full.on ? 'Leave full screen (Esc)' : 'Full screen'}
          className="absolute right-2 top-2 rounded-lg bg-black/45 p-2 text-white hover:bg-black/65"
        >
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            {full.on ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /> : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}
          </svg>
        </button>
      )}
    </div>
  );
}

/**
 * Full screen for the board, where the browser allows it (not on iPhone Safari). It is the board's
 * parent that goes full screen, so choices shown over the board (promotion) come along.
 */
function useFullscreen(box: React.RefObject<HTMLDivElement | null>) {
  const [on, setOn] = useState(false);
  const target = () => box.current?.parentElement ?? box.current;
  useEffect(() => {
    const sync = () => setOn(!!document.fullscreenElement && document.fullscreenElement === (box.current?.parentElement ?? box.current));
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, [box]);
  const available = typeof document !== 'undefined' && !!document.fullscreenEnabled;
  const toggle = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void target()?.requestFullscreen().catch(() => {});
  };
  return { on, available, toggle };
}

/** Can this browser draw WebGL at all? Checked once before the 3D board mounts. */
function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') ?? c.getContext('webgl'));
  } catch {
    return false;
  }
}

/** Idle frames (breathing warriors, torch flicker) on High quality: about 30 a second. */
const IDLE_FRAME = 1 / 30;

function Scene(props: Board3DProps & { set: PieceSet; quality: Quality; view: StartView }) {
  const { state, move, orientation, autoTurn, fast, resetKey, onSquareClick, set: pieceSet, quality, view } = props;
  const animations = useSettings((s) => s.animations);
  const cinematic = useSettings((s) => s.cinematic);
  const time = useSettings((s) => s.scene3d);
  const { invalidate, scene, gl, camera } = useThree();
  const pieces = useMemo(() => new Group(), []);
  // One runner for the board's life; a new piece set rebuilds its models in place.
  const [runner] = useState(() => new SceneRunner(pieces, pieceSet, (n) => playSounds([n]), playSample));
  useEffect(() => {
    runner.useSet(pieceSet);
    invalidate();
    // The set's recorded sounds (footsteps, blows, cries) load in the background.
    void loadSamples(pieceSet.sounds?.() ?? {});
  }, [runner, pieceSet, invalidate]);
  useEffect(() => () => stopSamples(), []);
  runner.cinematic = cinematic;
  const setBusy = useSceneGate((s) => s.setBusy);
  const busy = useSceneGate((s) => s.busy);

  // The battlefield: built once per quality level, torch lights only on High.
  const field = useMemo(() => buildBattlefield({ sides: SIDE_COLOURS, light: quality.level === 'high', time }), [quality.level, time]);
  useEffect(() => {
    scene.background = field.sky;
    scene.fog = new Fog(new ThreeColor(time === 'day' ? '#cfe0ee' : '#4a3c3a'), 24, 70);
    return () => {
      scene.background = null;
      scene.fog = null;
    };
  }, [scene, field, time]);
  useEffect(() => () => field.dispose(), [field]);
  const sun = LIGHTS[time];

  // Something for polished armour, crowns and the cannon's bronze to reflect: without it metal
  // renders almost black and the two armies look alike. Made once from a simple lit room.
  useEffect(() => {
    const pmrem = new PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const env = pmrem.fromScene(room, 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = time === 'day' ? 0.9 : 0.6;
    room.dispose();
    pmrem.dispose();
    invalidate();
    return () => {
      scene.environment = null;
      env.dispose();
    };
  }, [gl, scene, time, invalidate]);

  // Feed every new state to the runner; it animates or jumps as needed.
  useEffect(() => {
    runner.show(state, move ?? null, animations);
    setBusy(runner.busy);
    invalidate();
  }, [runner, state, move, animations, setBusy, invalidate]);

  useEffect(() => () => setBusy(false), [setBusy]);

  // Build every shader the fights will need now, so the first capture doesn't stall.
  useEffect(() => {
    const warm = new Group();
    for (const o of pieceSet.samples?.() ?? []) warm.add(o);
    scene.add(warm);
    try {
      gl.compile(scene, camera);
    } catch {
      // Only a warm-up: the fights still work, they may just stutter once.
    }
    scene.remove(warm);
    invalidate();
  }, [pieceSet, scene, gl, camera, field, invalidate]);

  // Cinematic captures: the camera follows the runner's focus while a fight plays.
  const focus = useRef<Vector3 | null>(null);
  const clock = useRef(0);
  const idle = useRef(0);
  useFrame((_, delta) => {
    // Cap the step so a tab coming back from the background doesn't skip a whole capture.
    const dt = Math.min(delta, 0.05);
    clock.current += dt;
    field.update(clock.current);
    focus.current = cinematic && runner.busy ? runner.focus : null;
    if (runner.busy) {
      if (!runner.tick(dt, fast)) setBusy(false);
      invalidate();
      return;
    }
    runner.ambient(dt);
    if (runner.settling) return void invalidate();
    // Nothing playing: on High keep the warriors breathing at a gentle frame rate; on Low, rest.
    if (quality.level === 'high') {
      clearTimeout(idle.current);
      idle.current = window.setTimeout(invalidate, IDLE_FRAME * 1000);
    }
  });
  useEffect(() => () => clearTimeout(idle.current), []);

  // Which side the camera looks from: the Flip button, or (two players on one screen) whoever moves next.
  const [side, setSide] = useState<Color>(orientation);
  const dragged = useRef(false);
  useEffect(() => setSide(orientation), [orientation]);
  useEffect(() => {
    if (!autoTurn || busy) return;
    if (dragged.current) dragged.current = false;
    else setSide(state.turn);
  }, [autoTurn, busy, state.turn]);

  usePicking(pieces, runner, state.board, onSquareClick);

  return (
    <>
      <hemisphereLight args={[sun.sky, sun.ground, sun.ambient]} />
      <directionalLight
        position={sun.position}
        intensity={sun.intensity}
        color={sun.color}
        castShadow={quality.shadows}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
        shadow-bias={-0.0005}
      />
      <primitive object={field.root} />
      <Coordinates />
      <Highlights {...props} theme={WAR_THEME} />
      <primitive object={pieces} />
      <CameraRig side={side} resetKey={resetKey} onUserMove={() => (dragged.current = true)} focus={focus} view={view} />
    </>
  );
}

/** Taps (not drags) on the canvas become square clicks: a tapped piece wins over the board under it. */
function usePicking(pieces: Group, runner: SceneRunner, board: BoardProps['state']['board'], onSquareClick: (s: number) => void) {
  const { gl, camera } = useThree();
  const latest = useRef({ board, onSquareClick });
  latest.current = { board, onSquareClick };
  useEffect(() => {
    const el = gl.domElement;
    let down: { x: number; y: number; id: number } | null = null;
    const raycaster = new Raycaster();
    const ground = new Plane(new Vector3(0, 1, 0), 0);
    const onDown = (e: PointerEvent) => {
      if (e.isPrimary) down = { x: e.clientX, y: e.clientY, id: e.pointerId };
    };
    const onUp = (e: PointerEvent) => {
      if (!down || down.id !== e.pointerId || !isTap(down, { x: e.clientX, y: e.clientY })) return;
      down = null;
      const rect = el.getBoundingClientRect();
      const ndc = new Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const { board: b, onSquareClick: click } = latest.current;
      for (const hit of raycaster.intersectObject(pieces, true)) {
        if (!hit.object.visible) continue;
        const id = runner.idOf(hit.object);
        const square = id === null ? -1 : b.findIndex((p) => p?.id === id);
        if (square >= 0) return click(square);
      }
      const point = raycaster.ray.intersectPlane(ground, new Vector3());
      const square = point && worldToSquare(point.x, point.z);
      if (square !== null && square !== undefined) click(square);
    };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointerup', onUp);
    return () => {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointerup', onUp);
    };
  }, [gl, camera, pieces, runner]);
}

/** Files and ranks carved into the stone rim round the board (a see-through layer just above it). */
function Coordinates() {
  const show = useSettings((s) => s.showCoordinates);
  const texture = useMemo(() => {
    const size = 1024;
    const span = 9.4; // the rim's outer width in squares
    const px = size / span;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d')!;
    g.font = `bold ${Math.round(px * 0.34)}px Georgia, serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#f1e2bf';
    g.shadowColor = 'rgba(0, 0, 0, 0.8)';
    g.shadowBlur = 6;
    // Board square i runs from i to i+1 squares from the board's edge, 0.7 inside the rim.
    const at = (i: number) => (span / 2 - 4 + i + 0.5) * px;
    const edge = (span / 2 - 4.4) * px; // the middle of the rim
    // Each label faces outwards from its edge, so it reads the right way up from that side.
    const label = (text: string, x: number, y: number, angle: number) => {
      g.save();
      g.translate(x, y);
      g.rotate(angle);
      g.fillText(text, 0, 0);
      g.restore();
    };
    for (let i = 0; i < 8; i++) {
      label('abcdefgh'[i], at(i), size - edge, 0); // White's edge (+z is the bottom of the texture)
      label('abcdefgh'[i], at(i), edge, Math.PI); // Black's edge
      label(String(8 - i), edge, at(i), Math.PI / 2); // a-file edge
      label(String(8 - i), size - edge, at(i), -Math.PI / 2); // h-file edge
    }
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    return t;
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  if (!show) return null;
  return (
    <mesh position={[0, 0.152, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[9.4, 9.4]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}
