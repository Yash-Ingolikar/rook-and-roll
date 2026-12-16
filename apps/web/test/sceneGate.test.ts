import { describe, expect, it } from 'vitest';
import { useSceneGate, waitForIdle } from '../src/game/sceneGate';

describe('scene gate', () => {
  it('resolves at once when the scene is idle', async () => {
    useSceneGate.getState().setBusy(false);
    await expect(waitForIdle()).resolves.toBeUndefined();
  });

  it('waits until the scene stops being busy', async () => {
    useSceneGate.getState().setBusy(true);
    let done = false;
    const wait = waitForIdle().then(() => (done = true));
    await Promise.resolve();
    expect(done).toBe(false);
    useSceneGate.getState().setBusy(false);
    await wait;
    expect(done).toBe(true);
  });
});
