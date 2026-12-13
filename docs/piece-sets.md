# The 3D board and piece sets

3D Chess draws the board with [three.js](https://threejs.org) through React Three Fiber. Everything
lives in `apps/web/src/board3d/` and is loaded only when a 3D game opens (`React.lazy` in
`pages/Chess3DGame.tsx`), so the catalogue and the other modes never download three.js.

## How it fits together

| File | Job |
| --- | --- |
| `Board3D.tsx` | The canvas, table, board, lights, tap-to-move picking. Takes the 2D `BoardProps` plus `move`. |
| `Highlights.tsx` | Selected square, legal moves, last move, check: the 2D board's markings, laid flat. |
| `CameraRig.tsx` | Orbit camera with limits, Reset view, and gliding to a side (Flip, or the player to move). |
| `runner.ts` | Keeps the pieces in step with the game. Plays a new state as an animation when it is the old state plus one move, otherwise jumps straight to it (undo, new game, reconnect). |
| `plan.ts` | Turns one chess move into animation steps: move, attack (melee or ranged), die, promote. |
| `queue.ts` | Plays plans in order; triple speed when behind, double in 1+0 games. |
| `quality.ts` | Low (phones: no shadows, fewer pixels) or High; "auto" picks from the device. |
| `sets/` | The piece sets. |

The game state is always the truth. Moves and clocks never wait for animations, with one exception:
against the bot, the bot plays its answer only once the scene is idle (`game/sceneGate.ts`), so a
capture is never cut short. Only the bot's clock runs while it waits.

`runner.ts`, `plan.ts`, `queue.ts` and the Warriors set have no React or WebGL in them and are tested
in Node (`apps/web/test/`).

## Adding a piece set

1. Make a folder `apps/web/src/board3d/sets/<id>/` whose index exports a `PieceSet` (`sets/types.ts`):
   - `build(kind, color)`: a `PieceModel` whose `root` stands on the board (origin = middle of the base,
     about 1 unit = 1 square) and faces the enemy. Set `root.userData.facing` to that rotation.
   - `move`, `attack`, `die`, `promote`: return an `Anim` (`update(dt)` until it returns true, `finish()`
     to jump to the end). `attack` must end with the piece back where it started; `die` must end with
     the piece hidden; anything added to the scene must be removed by the end (and by `finish()`).
2. Add it to `PIECE_SETS` in `sets/index.ts`.
3. Copy `test/warriors.test.ts` for the new set: every piece builds, sizes, the triangle budget and
   that every animation finishes cleanly.

Budget: a full army of 32 pieces under 30,000 triangles; no textures over 512 px. A set built from
model files (glTF/GLB) is fine as long as its licence allows use on a public website and in a public
repo (CC0 is easiest: Quaternius, Kenney). Load its files lazily in `build` and keep them under
about 1 MB for the whole set.

## The Warriors set

Built from boxes, cylinders, cones and spheres in code (`sets/warriors/`), so there are no model files:

| Piece | Warrior | Capture |
| --- | --- | --- |
| King | King (big crown, cape, sword) | walks up, sword strike |
| Queen | Queen (crown, gown, staff) | walks up, staff strike |
| Rook | Cannon (wheels, pennant) | fires a cannonball from where it stands |
| Bishop | Archer (hood, bow, quiver) | shoots an arrow from where it stands |
| Knight | Horseman (rider with lance) | leaps in an arc; strikes up close |
| Pawn | Swordsman (helmet, shield, sword) | walks up, sword strike |

White is ivory and gold, Black charcoal and red. The loser tips over and vanishes in a puff of smoke.
