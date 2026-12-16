/**
 * Player settings: board theme, sound, piece animation, coordinates. Saved in this browser.
 */
import { useState } from 'react';
import { useSettings, type Quality3d } from '../settings';
import { Dialog } from './Dialog';
import { ThemePicker } from './ThemePicker';

export function SettingsButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Settings"
        title="Settings"
        className="grid h-9 w-9 place-items-center rounded-lg text-stone-600 transition hover:bg-stone-200 hover:text-stone-900 focus-visible:outline-2 focus-visible:outline-stone-800"
      >
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      </button>
      <SettingsDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function SettingsDialog({ open, onClose }: { open: boolean; onClose(): void }) {
  const s = useSettings();
  return (
    <Dialog open={open} onClose={onClose} title="Settings" width="28rem">
      <div className="divide-y divide-stone-200">
        <Row title="Board colours" text="Green and cream, or wood.">
          <ThemePicker />
        </Row>
        <Row title="Sound effects" text="Moves, captures, check, level-ups, cards and claimed squares.">
          <Switch on={s.sound} onChange={s.setSound} label="Sound effects" />
        </Row>
        <Row title="Piece animation" text="Pieces slide to their new square. In 3D Chess, the fights.">
          <Switch on={s.animations} onChange={s.setAnimations} label="Piece animation" />
        </Row>
        <Row title="3D picture quality" text="Auto picks Low on phones: no shadows, fewer pixels, smoother.">
          <select
            value={s.quality3d}
            onChange={(e) => s.setQuality3d(e.target.value as Quality3d)}
            aria-label="3D picture quality"
            className="rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-sm font-semibold text-stone-800"
          >
            <option value="auto">Auto</option>
            <option value="low">Low</option>
            <option value="high">High</option>
          </select>
        </Row>
        <Row title="Turn the 3D camera" text="3D Chess on one screen: the view turns to whoever moves next.">
          <Switch on={s.turnCamera} onChange={s.setTurnCamera} label="Turn the 3D camera" />
        </Row>
        <Row title="3D scene" text="3D Chess: a bright day, or dusk with torchlight.">
          <select
            value={s.scene3d}
            onChange={(e) => s.setScene3d(e.target.value as 'day' | 'dusk')}
            aria-label="3D scene"
            className="rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-sm font-semibold text-stone-800"
          >
            <option value="day">Day</option>
            <option value="dusk">Dusk</option>
          </select>
        </Row>
        <Row title="Cinematic captures" text="3D Chess: the camera closes in on each fight and it plays slower. Off keeps captures quick.">
          <Switch on={s.cinematic} onChange={s.setCinematic} label="Cinematic captures" />
        </Row>
        <Row title="Coordinates" text="Letters and numbers on the board edge.">
          <Switch on={s.showCoordinates} onChange={s.setShowCoordinates} label="Coordinates" />
        </Row>
      </div>
    </Dialog>
  );
}

function Row({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
      <div>
        <p className="font-semibold text-stone-900">{title}</p>
        <p className="text-sm text-stone-500">{text}</p>
      </div>
      {children}
    </div>
  );
}

function Switch({ on, onChange, label }: { on: boolean; onChange(on: boolean): void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative h-7 w-12 shrink-0 rounded-full transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-800 ${
        on ? 'bg-emerald-600' : 'bg-stone-300'
      }`}
    >
      <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-[left] ${on ? 'left-[1.4rem]' : 'left-0.5'}`} />
    </button>
  );
}
