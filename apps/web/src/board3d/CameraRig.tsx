/**
 * The camera: starts behind one army at a 3/4 angle, can be dragged round (within limits, never
 * under the board) and zoomed, and glides to another side or back to the start when asked.
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Spherical, Vector3 } from 'three';
import type { Color } from '@rook-and-roll/engine';

/** Start view: 55° down from straight above, 11 squares away. */
export const START_POLAR = (55 * Math.PI) / 180;
export const START_DISTANCE = 11;
const MIN_POLAR = (20 * Math.PI) / 180;
const MAX_POLAR = (75 * Math.PI) / 180;

/** Behind White = looking from +z (azimuth 0); behind Black = from -z (azimuth π). */
export const sideAzimuth = (side: Color) => (side === 'w' ? 0 : Math.PI);

export function startPosition(side: Color): [number, number, number] {
  const v = new Vector3().setFromSpherical(new Spherical(START_DISTANCE, START_POLAR, sideAzimuth(side)));
  return [v.x, v.y, v.z];
}

export function CameraRig({ side, resetKey, onUserMove }: { side: Color; resetKey: number; onUserMove(): void }) {
  const { camera, gl, invalidate } = useThree();
  const userMove = useRef(onUserMove);
  userMove.current = onUserMove;
  /** Where the camera is gliding to, or null when it is where it should be. */
  const goal = useRef<{ azimuth: number; polar?: number; distance?: number } | null>(null);
  const controls = useMemo(() => {
    const c = new OrbitControls(camera, gl.domElement);
    c.enablePan = false;
    c.enableDamping = false;
    c.minPolarAngle = MIN_POLAR;
    c.maxPolarAngle = MAX_POLAR;
    c.minDistance = 7;
    c.maxDistance = 16;
    return c;
  }, [camera, gl]);
  useEffect(() => {
    const onChange = () => invalidate();
    // A drag takes over from any glide in progress.
    const onStart = () => {
      goal.current = null;
      userMove.current();
    };
    controls.addEventListener('change', onChange);
    controls.addEventListener('start', onStart);
    return () => {
      controls.removeEventListener('change', onChange);
      controls.removeEventListener('start', onStart);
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
    goal.current = { azimuth: sideAzimuth(side), polar: START_POLAR, distance: START_DISTANCE };
    invalidate();
    // Only a press of Reset view: the side is read, not watched.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);

  useFrame((_, dt) => {
    const g = goal.current;
    if (!g) return;
    const s = new Spherical().setFromVector3(camera.position);
    const k = Math.min(1, dt * 5);
    const dAz = Math.atan2(Math.sin(g.azimuth - s.theta), Math.cos(g.azimuth - s.theta));
    s.theta += dAz * k;
    if (g.polar !== undefined) s.phi += (g.polar - s.phi) * k;
    if (g.distance !== undefined) s.radius += (g.distance - s.radius) * k;
    camera.position.setFromSpherical(s);
    camera.lookAt(0, 0, 0);
    controls.update();
    const close = Math.abs(dAz) < 0.002 && (g.polar === undefined || Math.abs(g.polar - s.phi) < 0.002) && (g.distance === undefined || Math.abs(g.distance - s.radius) < 0.01);
    if (close) goal.current = null;
    invalidate();
  });

  return null;
}
