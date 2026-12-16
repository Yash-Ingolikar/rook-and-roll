/**
 * The camera: starts behind one army at a 3/4 angle, can be dragged round (within limits, never
 * under the board) and zoomed, and glides to another side or back to the start when asked.
 */
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Spherical, Vector3 } from 'three';
import type { Color } from '@rook-and-roll/engine';

/** Start view: 50° down from straight above, 12.5 squares away. */
export const START_POLAR = (50 * Math.PI) / 180;
export const START_DISTANCE = 12.5;
const MIN_POLAR = (20 * Math.PI) / 180;
const MAX_POLAR = (75 * Math.PI) / 180;

/** Behind White = looking from +z (azimuth 0); behind Black = from -z (azimuth π). */
export const sideAzimuth = (side: Color) => (side === 'w' ? 0 : Math.PI);

/** The start view: angle down from straight above, and distance. Phones in portrait look more from above. */
export interface StartView {
  polar: number;
  distance: number;
}
export const WIDE_VIEW: StartView = { polar: START_POLAR, distance: START_DISTANCE };
export const PORTRAIT_VIEW: StartView = { polar: (36 * Math.PI) / 180, distance: 13.8 };

export function startPosition(side: Color, view: StartView = WIDE_VIEW): [number, number, number] {
  const v = new Vector3().setFromSpherical(new Spherical(view.distance, view.polar, sideAzimuth(side)));
  return [v.x, v.y, v.z];
}

/** How close the cinematic camera comes to a fight, in squares. */
const CLOSE_DISTANCE = 6.5;
const ORIGIN = new Vector3();

export function CameraRig({
  side,
  resetKey,
  onUserMove,
  focus,
  view = WIDE_VIEW,
}: {
  side: Color;
  /** Where Reset view goes back to. */
  view?: StartView;
  resetKey: number;
  onUserMove(): void;
  /** Cinematic captures: where the current fight is, or null to look at the whole board. */
  focus?: MutableRefObject<Vector3 | null>;
}) {
  const { camera, gl, invalidate } = useThree();
  const userMove = useRef(onUserMove);
  userMove.current = onUserMove;
  /** Where the camera is gliding to, or null when it is where it should be. */
  const goal = useRef<{ azimuth: number; polar?: number; distance?: number } | null>(null);
  /** True while the glide itself moves the camera, so it isn't mistaken for a drag. */
  const gliding = useRef(false);
  const controls = useMemo(() => {
    const c = new OrbitControls(camera, gl.domElement);
    c.enablePan = false;
    c.enableDamping = false;
    c.minPolarAngle = MIN_POLAR;
    c.maxPolarAngle = MAX_POLAR;
    c.minDistance = 5;
    c.maxDistance = 20;
    return c;
  }, [camera, gl]);
  useEffect(() => {
    // A real drag (the camera moves while a finger or button is down) takes over from any glide.
    // A tap only presses and releases, so it never cancels a glide.
    let pressed = false;
    const onStart = () => (pressed = true);
    const onEnd = () => (pressed = false);
    const onChange = () => {
      if (pressed && !gliding.current) {
        goal.current = null;
        userMove.current();
      }
      invalidate();
    };
    controls.addEventListener('start', onStart);
    controls.addEventListener('end', onEnd);
    controls.addEventListener('change', onChange);
    return () => {
      controls.removeEventListener('start', onStart);
      controls.removeEventListener('end', onEnd);
      controls.removeEventListener('change', onChange);
      controls.dispose();
    };
  }, [controls, invalidate]);
  useEffect(() => {
    goal.current = { azimuth: sideAzimuth(side) };
    invalidate();
  }, [side, invalidate]);

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    goal.current = { azimuth: sideAzimuth(side), polar: view.polar, distance: view.distance };
    controls.target.copy(ORIGIN);
    before.current = null;
    invalidate();
    // Only a press of Reset view: the side is read, not watched.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);

  /** Distance the player had before a close-up, to go back to afterwards. */
  const before = useRef<number | null>(null);

  useFrame((_, dt) => {
    const k = Math.min(1, dt * 5);
    const target = controls.target;
    const offset = new Vector3().subVectors(camera.position, target);
    const s = new Spherical().setFromVector3(offset);
    let moved = false;

    // Cinematic captures: slide the view onto the fight and come in close, then back out.
    const f = focus?.current ?? null;
    if (f || before.current !== null) {
      const aim = f ? new Vector3(f.x, 0.5, f.z) : ORIGIN;
      if (f && before.current === null) before.current = s.radius;
      const radius = f ? Math.min(CLOSE_DISTANCE, before.current!) : before.current!;
      const c = Math.min(1, dt * 2.5);
      target.lerp(aim, c);
      s.radius += (radius - s.radius) * c;
      if (!f && target.distanceTo(ORIGIN) < 0.01 && Math.abs(s.radius - radius) < 0.02) {
        target.copy(ORIGIN);
        s.radius = radius;
        before.current = null;
      }
      moved = true;
    }

    const g = goal.current;
    if (g) {
      const dAz = Math.atan2(Math.sin(g.azimuth - s.theta), Math.cos(g.azimuth - s.theta));
      s.theta += dAz * k;
      if (g.polar !== undefined) s.phi += (g.polar - s.phi) * k;
      if (g.distance !== undefined) s.radius += (g.distance - s.radius) * k;
      const close = Math.abs(dAz) < 0.002 && (g.polar === undefined || Math.abs(g.polar - s.phi) < 0.002) && (g.distance === undefined || Math.abs(g.distance - s.radius) < 0.01);
      if (close) goal.current = null;
      moved = true;
    }
    if (!moved) return;
    camera.position.copy(target).add(offset.setFromSpherical(s));
    camera.lookAt(target);
    gliding.current = true;
    controls.update();
    gliding.current = false;
    invalidate();
  });

  return null;
}
