# The 3D board and piece sets

3D Chess draws the board with [three.js](https://threejs.org) through React Three Fiber. Everything
lives in `apps/web/src/board3d/` and is loaded only when a 3D game opens (`React.lazy` in
`pages/Chess3DGame.tsx`), so the catalogue and the other modes never download three.js or the
piece models.

## How it fits together

| File | Job |
| --- | --- |
| `Board3D.tsx` | The canvas, lights, coordinates, tap-to-move picking; loads the piece set first (falls back to the 2D board if it can't). Takes the 2D `BoardProps` plus `move`. |
| `battlefield.ts` | The medieval scene round the board: stone board and rim, castle walls with banners in each army's colour, torches, hills, dusk sky. All drawn in code. |
| `Highlights.tsx` | Selected square, legal moves, last move, check: the 2D board's markings, laid flat. |
| `CameraRig.tsx` | Orbit camera with limits, Reset view, gliding to a side (Flip, or the player to move), and the close-up on each fight when Cinematic captures is on. |
| `runner.ts` | Keeps the pieces in step with the game. Plays a new state as an animation when it is the old state plus one move, otherwise jumps straight to it (undo, new game, reconnect). Adds the Kings' reactions: fear in check, yielding at checkmate, calm again after. |
| `plan.ts` | Turns one chess move into animation steps: move, attack (melee or ranged), die, promote, react. |
| `queue.ts` | Plays plans in order; triple speed when behind, double in 1+0 games; captures a little faster unless Cinematic captures is on. |
| `quality.ts` | Low (phones: no shadows, fewer pixels, the lighter `lite/` models) or High; "auto" picks from the device. |
| `sets/` | The piece sets. |

The game state is always the truth. Moves and clocks never wait for animations, with one exception:
against the bot, the bot plays its answer only once the scene is idle (`game/sceneGate.ts`), so a
capture is never cut short. Only the bot's clock runs while it waits.

`runner.ts`, `plan.ts`, `queue.ts` and the Warriors set have no React or WebGL in them and are tested
in Node (`apps/web/test/`).

## Adding a piece set

1. Make a folder `apps/web/src/board3d/sets/<id>/` whose index exports a `PieceSet` (`sets/types.ts`):
   - `load()` (optional): fetch model files; the board waits for it and shows the 2D board if it fails.
   - `build(kind, color)`: a `PieceModel` whose `root` stands on the board (origin = middle of the base,
     about 1 unit = 1 square) and faces the enemy. Set `root.userData.facing` to that rotation.
   - `move`, `attack`, `die`, `promote`, and optionally `react` (the King's moods): return an `Anim`
     (`update(dt)` until it returns true, `finish()` to jump to the end). `die` must end with the piece
     hidden. Each gets a `Stage`: the scene to add effects to, `sound(name)` (made-up sounds),
     `sample(name, { loop })` (the set's recorded clips; returns a stop function), and `quick` (play
     the short version of a death). Mark effects with `userData.fx` and remove them in `tick`/`reset`;
     stop any looping clip by the end of the animation and in `reset`.
   - `sounds()` (optional): the recorded clips, name → URL (the board loads them in the background).
     Warriors keeps its 19 clips in `public/sets/warriors/sounds/` (built by `tools/sounds/`): a
     footstep loop and an attack per piece, a defeat per piece but the King, plus `check` and
     `checkmate`. Sound files need the same licence care as models; credit CC-BY ones in CREDITS.md.
   - `pose(king, mood)`: the King's mood without animating (after undo or reconnect).
2. Add it to `PIECE_SETS` in `sets/index.ts`.
3. Copy `test/warriors.test.ts` for the new set: every piece builds, sizes, the triangle budget and
   that every animation finishes cleanly.

Budget: a full board of 32 pieces under 350,000 triangles (under 170,000 for the `lite/` copies loaded on Low quality); no textures over 512 px. Model files
(glTF/GLB) must have a licence that allows use on a public website and in a public repo (CC0 is
easiest: Quaternius, Kenney).

## The Warriors set

Rigged, animated characters made in Blender (`tools/blender/`, one script per piece, `build_all.sh`
builds and slims them into `apps/web/public/sets/warriors/`). Bodies, outfits and the base clips are
Quaternius CC0 packs (see `CREDITS.md` there); the armour, crowns, weapons, the cannon, the horse's
barding and the custom clips (bow draw, potion throw, fear, yield, riding) are made by the scripts.
The scenes are choreographed in code in `sets/warriors/index.ts`; effects (fire, smoke, dust, sparks,
debris) are in `fx.ts`.

| Piece | Warrior | Attack | Death |
| --- | --- | --- | --- |
| King | King in a gold coat with a greatsword | walks up, heavy sword strike | never captured: frightened in check, at checkmate drops his sword and kneels, crown rolls away |
| Queen | Queen in a gown and crown | throws a potion from close range | screams and turns to dust |
| Rook | Cannon on wheels | fires a fireball from where it stands | the whole mechanism blows apart |
| Bishop | Archer | shoots an arrow from where it stands | bow snaps, he kneels with hands up and is led away |
| Knight | Knight on an armoured horse | charges, sword from the saddle | thrown from the saddle; the horse rears and bolts |
| Pawn | Armoured swordsman with shield | charges and cuts | a last salute (cinematic), then falls |

White wears ivory and gold, Black steel and crimson. No blood anywhere. To change a model, edit its
script and run `QPACKS=/path/to/unpacked/packs tools/blender/build_all.sh` (Blender 4, Node).
