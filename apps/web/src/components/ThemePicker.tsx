import { BOARD_THEMES, useSettings } from '../settings';

/** Swatches to switch the board colours. */
export function ThemePicker() {
  const { boardTheme, setBoardTheme } = useSettings();
  return (
    <div className="flex items-center gap-2" role="radiogroup" aria-label="Board theme">
      {BOARD_THEMES.map((t) => (
        <button
          key={t.id}
          type="button"
          role="radio"
          aria-checked={boardTheme === t.id}
          title={t.name}
          onClick={() => setBoardTheme(t.id)}
          className={`grid h-9 w-9 grid-cols-2 overflow-hidden rounded-lg ring-offset-2 transition ${
            boardTheme === t.id ? 'ring-2 ring-stone-800' : 'opacity-70 hover:opacity-100'
          }`}
        >
          <span style={{ background: t.light }} />
          <span style={{ background: t.dark }} />
          <span style={{ background: t.dark }} />
          <span style={{ background: t.light }} />
        </button>
      ))}
    </div>
  );
}
