# Warriors sounds

Builds `apps/web/public/sets/warriors/sounds/*.mp3` from free OpenGameArt clips (credits in
`apps/web/public/sets/warriors/CREDITS.md`).

1. Download each source page's files from `https://opengameart.org/content/<slug>` into
   `/tmp/sfx/dl/<slug>/` and unpack the zip/7z archives next to them (`<name>_x/`).
   The slugs are the folder names used in `build.py`.
2. `python3 tools/sounds/build.py` makes the 57 listening-page options (A/B/C per row) in
   `/tmp/sfxwork/out/` (needs numpy and ffmpeg).
3. `python3 tools/sounds/game.py` writes the picked sounds into the game. Footsteps are cut to
   an exact loop; every clip is loudness-matched (-18 LUFS) and saved as mono 80 kbps MP3.

To change a pick, edit its line in `game.py` (the matching option is in `build.py`) and run it again.
