/**
 * Lets the bot wait for the 3D board's animations before it plays, so a capture is never cut short.
 * Only the 3D board ever marks the scene busy; for the other modes the bot never waits here.
 */
import { create } from 'zustand';

interface SceneGate {
  busy: boolean;
  setBusy(busy: boolean): void;
}

export const useSceneGate = create<SceneGate>()((set) => ({
  busy: false,
  setBusy: (busy) => set({ busy }),
}));

/** Resolves once no animation is playing (at once if none is). */
export function waitForIdle(): Promise<void> {
  if (!useSceneGate.getState().busy) return Promise.resolve();
  return new Promise((resolve) => {
    const stop = useSceneGate.subscribe((s) => {
      if (!s.busy) {
        stop();
        resolve();
      }
    });
  });
}
