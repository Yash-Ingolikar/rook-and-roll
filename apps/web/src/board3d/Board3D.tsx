/**
 * The 3D board: a wooden table, the board, highlights matching the 2D board, the pieces of a
 * piece set, and a camera you can turn. It takes the same props as the 2D `Board` (plus a few of
 * its own), so a page can show either. Loaded lazily: three.js is only downloaded here.
 */
import { Component, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { CanvasTexture, Group, Plane, Raycaster, RepeatWrapping, SRGBColorSpace, Vector2, Vector3 } from 'three';
import type { Color } from '@rook-and-roll/engine';
import type { BoardProps } from '../components/Board';
import { useSceneGate } from '../game/sceneGate';
import { useBoardTheme, useSettings } from '../settings';
import { CameraRig, startPosition } from './CameraRig';
import { isTap, worldToSquare } from './coords';
import { Highlights } from './Highlights';
import { resolveQuality, thisDevice } from './quality';
import { SceneRunner } from './runner';
import { DEFAULT_SET, PIECE_SETS } from './sets';

export interface Board3DProps extends BoardProps {
  /** Piece set id; defaults to Warriors. */
  pieceSet?: string;
  /** Turn the camera to the player to move after each move (two people on one screen). */
  autoTurn: boolean;
  /** Very fast games (1+0): animations run at double speed. */
  fast: boolean;
  /** Changes when the player presses Reset view. */
  resetKey: number;
  /** WebGL failed: the page shows the 2D board instead. */
  onWebGLError(): void;
}

export default function Board3D(props: Board3DProps) {
  const quality3d = useSettings((s) => s.quality3d);
  const quality = useMemo(() => resolveQuality(quality3d, thisDevice()), [quality3d]);
  const [initialSide] = useState(props.orientation);
  const [supported] = useState(webglAvailable);
  const { onWebGLError } = props;
  useEffect(() => {
    if (!supported) onWebGLError();
  }, [supported, onWebGLError]);
  if (!supported) return null;

  return (
    <div className="aspect-[5/4] w-full touch-none select-none overflow-hidden rounded-md bg-[#3b2a1d] shadow-lg" role="grid" aria-label="3D chess board">
      <WebGLBoundary onError={props.onWebGLError}>
      <Canvas
        key={quality.level}
        frameloop="demand"
        dpr={[1, quality.dpr]}
        shadows={quality.shadows}
        camera={{ fov: 38, position: startPosition(initialSide), near: 0.5, far: 80 }}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener('webglcontextlost', () => props.onWebGLError(), { once: true });
        }}
      >
        <Scene {...props} shadows={quality.shadows} />
      </Canvas>
      </WebGLBoundary>
    </div>
  );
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

/** If the 3D board crashes while starting, the page falls back to the 2D board instead of a blank square. */
class WebGLBoundary extends Component<{ onError(): void; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function Scene(props: Board3DProps & { shadows: boolean }) {
  const { state, move, orientation, autoTurn, fast, resetKey, onSquareClick, shadows } = props;
  const theme = useBoardTheme();
  const animations = useSettings((s) => s.animations);
  const { invalidate } = useThree();
  const pieces = useMemo(() => new Group(), []);
  const runner = useMemo(() => new SceneRunner(pieces, PIECE_SETS[props.pieceSet ?? DEFAULT_SET] ?? PIECE_SETS[DEFAULT_SET]), [pieces, props.pieceSet]);
  const setBusy = useSceneGate((s) => s.setBusy);
  const busy = useSceneGate((s) => s.busy);

  // Feed every new state to the runner; it animates or jumps as needed.
  useEffect(() => {
    runner.show(state, move ?? null, animations);
    setBusy(runner.busy);
    invalidate();
  }, [runner, state, move, animations, setBusy, invalidate]);

  useEffect(() => () => setBusy(false), [setBusy]);

  useFrame((_, dt) => {
    if (!runner.busy) return;
    // Cap the step so a tab coming back from the background doesn't skip a whole capture.
    const still = runner.tick(Math.min(dt, 0.05), fast);
    if (!still) setBusy(false);
    invalidate();
  });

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
      <hemisphereLight args={['#fff7e8', '#6b4a2f', 1.1]} />
      <directionalLight
        position={[4, 10, 6]}
        intensity={1.8}
        castShadow={shadows}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
      />
      <Table />
      <BoardFrame frame={theme.frame} light={theme.light} />
      {Array.from({ length: 64 }, (_, s) => {
        const file = s % 8;
        const rank = Math.floor(s / 8);
        const light = (file + rank) % 2 === 1;
        return (
          <mesh key={s} position={[file - 3.5, 0, 3.5 - rank]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[1, 1]} />
            <meshStandardMaterial color={light ? theme.light : theme.dark} roughness={0.9} />
          </mesh>
        );
      })}
      <Highlights {...props} theme={theme} />
      <primitive object={pieces} />
      <CameraRig side={side} resetKey={resetKey} onUserMove={() => (dragged.current = true)} />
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

/** A wooden table top with painted grain, made on a canvas (no image files). */
function Table() {
  const texture = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const g = c.getContext('2d')!;
    g.fillStyle = '#7a5436';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 70; i++) {
      g.strokeStyle = `rgba(${40 + (i % 3) * 20}, ${25 + (i % 4) * 8}, 12, ${0.15 + (i % 5) * 0.05})`;
      g.lineWidth = 1 + (i % 3);
      g.beginPath();
      const y = (i * 37) % 256;
      g.moveTo(0, y);
      for (let x = 0; x <= 256; x += 32) g.lineTo(x, y + Math.sin(x / 40 + i) * 4);
      g.stroke();
    }
    const t = new CanvasTexture(c);
    t.wrapS = t.wrapT = RepeatWrapping;
    t.repeat.set(4, 4);
    t.colorSpace = SRGBColorSpace;
    return t;
  }, []);
  return (
    <mesh position={[0, -0.32, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[40, 40]} />
      <meshStandardMaterial map={texture} roughness={0.95} />
    </mesh>
  );
}

/** The board's frame, with files and ranks painted on its rim. */
function BoardFrame({ frame, light }: { frame: string; light: string }) {
  const showCoordinates = useSettings((s) => s.showCoordinates);
  const texture = useMemo(() => {
    const size = 1024;
    const unit = size / 9; // the frame is 9 squares wide: the board plus half a square each side
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d')!;
    g.fillStyle = frame;
    g.fillRect(0, 0, size, size);
    if (showCoordinates) {
      g.fillStyle = light;
      g.font = `bold ${Math.round(unit * 0.3)}px system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      // Each label faces outwards from its edge, so it reads the right way up from that side.
      const label = (text: string, x: number, y: number, angle: number) => {
        g.save();
        g.translate(x, y);
        g.rotate(angle);
        g.fillText(text, 0, 0);
        g.restore();
      };
      for (let i = 0; i < 8; i++) {
        const along = unit * (i + 1);
        label('abcdefgh'[i], along, size - unit / 4, 0); // White's edge (+z is the bottom of the texture)
        label('abcdefgh'[i], along, unit / 4, Math.PI); // Black's edge
        label(String(8 - i), unit / 4, along, Math.PI / 2); // a-file edge
        label(String(8 - i), size - unit / 4, along, -Math.PI / 2); // h-file edge
      }
    }
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    return t;
  }, [frame, light, showCoordinates]);
  return (
    <group>
      <mesh position={[0, -0.001, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[9, 9]} />
        <meshStandardMaterial map={texture} roughness={0.8} />
      </mesh>
      <mesh position={[0, -0.16, 0]} castShadow receiveShadow>
        <boxGeometry args={[9, 0.31, 9]} />
        <meshStandardMaterial color={frame} roughness={0.8} />
      </mesh>
    </group>
  );
}
