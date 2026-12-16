/**
 * Player settings, saved in the browser (localStorage). When accounts arrive they will also be
 * saved on the player's profile.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface BoardTheme {
  id: string;
  name: string;
  light: string;
  dark: string;
  /** Last-move highlight, drawn over the square colour. */
  lastMove: string;
  /** Selected piece highlight. */
  selected: string;
  /** Last move or selection on a levelled-up square, drawn as an outline so the level tint stays visible. */
  outline: string;
  /** Dots and rings for legal moves. */
  hint: string;
  /** Board frame and coordinates. */
  frame: string;
}

export const BOARD_THEMES: BoardTheme[] = [
  {
    id: 'green',
    name: 'Green and cream',
    light: '#eeeed2',
    dark: '#769656',
    lastMove: 'rgba(246, 246, 105, 0.55)',
    selected: 'rgba(246, 246, 105, 0.75)',
    outline: '#f6f669',
    hint: 'rgba(20, 30, 10, 0.28)',
    frame: '#4b5f3a',
  },
  {
    id: 'wood',
    name: 'Wood',
    light: '#f2dfc0',
    dark: '#a8784c',
    lastMove: 'rgba(255, 214, 102, 0.5)',
    selected: 'rgba(255, 214, 102, 0.75)',
    outline: '#ffd666',
    hint: 'rgba(60, 30, 10, 0.3)',
    frame: '#6e4a2c',
  },
];

/** Square tints that show a piece's level. Level 1 has none. See-through, so light and dark squares still show. */
export const LEVEL_TINTS: Record<2 | 3, string> = {
  2: 'rgba(37, 99, 235, 0.55)', // blue
  3: 'rgba(147, 51, 234, 0.6)', // purple
};

/**
 * Territory Chess owner tints: White's squares orange, Black's blue. Chosen to read on both board
 * themes and to stay clear of the red used for check.
 */
export const TERRITORY_TINTS: Record<'w' | 'b', string> = {
  w: 'rgba(249, 115, 22, 0.5)', // orange
  b: 'rgba(37, 99, 235, 0.5)', // blue
};

export type Quality3d = 'auto' | 'low' | 'high';

/** Where a game is played: two people on this device, against the bot, or online. */
export type PlayPlace = 'local' | 'bot' | 'online';

interface Settings {
  boardTheme: string;
  showCoordinates: boolean;
  /** Sound effects for moves, captures, check, level-ups and cards. */
  sound: boolean;
  /** Pieces slide to their new square instead of jumping. */
  animations: boolean;
  /** 3D Chess picture quality: "auto" picks Low on phones and small machines. */
  quality3d: Quality3d;
  /** 3D Chess on one screen: turn the camera to the player to move after each move. */
  turnCamera: boolean;
  /** 3D Chess: captures play slower with the camera close in on the fight. Off = quick captures. */
  cinematic: boolean;
  setCinematic(on: boolean): void;
  /** 3D Chess scene: bright day or dusk with torches. */
  scene3d: 'day' | 'dusk';
  setScene3d(time: 'day' | 'dusk'): void;
  setQuality3d(q: Quality3d): void;
  setTurnCamera(on: boolean): void;
  setBoardTheme(id: string): void;
  setShowCoordinates(on: boolean): void;
  setSound(on: boolean): void;
  setAnimations(on: boolean): void;
  /** Last choices in the Play dialog, offered again next time. */
  lastPlace: PlayPlace;
  /** Preset id such as "3+2", or "none". */
  lastTimeControl: string;
  lastColor: 'w' | 'b' | 'random';
  /** Bot difficulty id, such as "medium". */
  lastBotLevel: string;
  setLastPlay(choice: { place: PlayPlace; timeControl: string; color: 'w' | 'b' | 'random'; botLevel?: string }): void;
}

/** Players who asked their device for less motion start with animations off. */
const prefersReducedMotion =
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export const useSettings = create<Settings>()(
  persist(
    (set) => ({
      boardTheme: 'green',
      showCoordinates: true,
      sound: true,
      animations: !prefersReducedMotion,
      setBoardTheme: (boardTheme) => set({ boardTheme }),
      setShowCoordinates: (showCoordinates) => set({ showCoordinates }),
      setSound: (sound) => set({ sound }),
      setAnimations: (animations) => set({ animations }),
      quality3d: 'auto',
      turnCamera: true,
      cinematic: false,
      setCinematic: (cinematic) => set({ cinematic }),
      scene3d: 'day',
      setScene3d: (scene3d) => set({ scene3d }),
      setQuality3d: (quality3d) => set({ quality3d }),
      setTurnCamera: (turnCamera) => set({ turnCamera }),
      lastPlace: 'local',
      lastTimeControl: 'none',
      lastColor: 'random',
      lastBotLevel: 'medium',
      setLastPlay: ({ place, timeControl, color, botLevel }) =>
        set((s) => ({ lastPlace: place, lastTimeControl: timeControl, lastColor: color, lastBotLevel: botLevel ?? s.lastBotLevel })),
    }),
    { name: 'rook-and-roll-settings' },
  ),
);

export function useBoardTheme(): BoardTheme {
  const id = useSettings((s) => s.boardTheme);
  return BOARD_THEMES.find((t) => t.id === id) ?? BOARD_THEMES[0];
}
