# 3D Chess: design

Status: for Yash's approval (13 Dec 2026). Builder check done; its points are settled below as marked. Thread "Plan 3D Chess with warrior pieces".

## Why

Rook & Roll's next mode is **3D Chess**: normal chess, played with animated 3D pieces that fight
when one captures another. The fun is the show (seeing a swordsman knock out an archer), not new
rules. The first piece set is **Warriors**; more sets (styles) come later, so sets must be plug-ins.

Reference for mood only: Yash's screenshots of the shareware program Schach3D (wooden table,
rotating camera, battle captures). Nothing is taken from it: no models, textures, animations or
look copied piece by piece, and the program is not reverse-engineered.

## Goals

- A new catalogue card, **3D Chess** (id `chess3d`), playable everywhere the other modes are: one
  screen, against the bot (all 4 levels), online by link or friend challenge, with every clock preset.
- Standard chess rules, exactly: castling, en passant, promotion, check, checkmate, stalemate,
  threefold repetition, fifty moves, insufficient material.
- A 3D board you can rotate and zoom, with tap-to-move as in the other modes (tap piece, see legal
  moves, tap square).
- **Warriors** set, low-poly, colourful and clean, made entirely in code by us:

  | Chess piece | Warrior | How it captures |
  | --- | --- | --- |
  | King | King (crown, robe, short sword) | walks up, sword hit |
  | Queen | Queen (crown, gown, staff or sceptre) | walks up, magic zap or staff hit |
  | Rook | Cannon (on wheels) | fires a cannonball from where it stands, then rolls over |
  | Bishop | Archer (hood, bow) | shoots an arrow from where it stands, then walks over |
  | Knight | Horseman (rider on horse) | leaps in an arc, lance or sword hit on landing |
  | Pawn | Swordsman (helmet, shield, sword) | walks up, sword hit |

- **Cartoon kills**: quick hit, the defeated piece falls over and vanishes in a puff of smoke.
  No blood. About 1.5 s per capture; quiet moves are a short walk or hop (about 0.5 s).
- Fast on phones: no downloads beyond code, no big textures, steady 60 fps on a mid-range phone
  with shadows off. *(Builder's call)* Measured with Chrome DevTools (Moto G Power profile, 4x CPU
  slowdown) during a capture, and checked on Yash's own phone before merging.

## Non-goals (for this version)

- Rule changes of any kind.
- 3D boards for Evolution, UNO or Territory (possible later: the 3D board takes the same inputs as
  the 2D one).
- Rigged characters from asset packs, AI-generated models, Blender files (possible later as another
  set; see "Piece sets").
- Physics, ragdolls, gore, music, custom rooms or scenery beyond a table.
- Ratings, leaderboards, matchmaking (deferred by Yash).

## Anti-goals (a failure even if it works)

- An animation that costs a player clock time or delays a move reaching the opponent.
- A 3D page that makes the rest of the site slower to load (three.js must load only on this page).
- Any asset we don't own or that isn't CC0.
- Tapping that is hard on a phone (tiny targets, camera that moves when you meant to tap).

## Approaches considered

1. **Toy warriors built in code (chosen by Yash, 13 Dec).** Each piece is built from simple shapes
   (boxes, cylinders, cones, spheres) with flat colours, grouped into parts (body, head, arms,
   weapon, horse legs) that code animates. Fully original, a few KB, one consistent style, nothing
   to download. Less detailed than rigged characters, and motions are simple.
2. **Free CC0 character packs (Quaternius, Kenney) mixed in Blender.** Real walk and attack
   animations, more lifelike. Needs Yash to download packs (this workspace can't reach those sites),
   Blender work, about 1 to 3 MB per set, and styles from different packs may not match.
3. **AI-generated models (Meshy).** Consistent look from prompts, but the free plan allows 10 downloads
   a month and needs a credit on the site; models are heavy and need rigging and cleanup.

Rendering library: **Three.js via React Three Fiber (+ drei)**, because the site is React and the
architecture doc already planned R3F behind the board. Babylon.js was rejected: a second UI model
and a larger download, with nothing we need that three.js lacks.

## Design

### Rules and everything around them

- `packages/variants/src/chess3d/`: a `Variant` that is the shared chess engine with
  `STANDARD_RULES` (as Territory uses), normal timeout (flag loses unless the opponent can't mate,
  matching the engine's existing rule), `chessMoveText`, and bot hints from `chessEval`,
  `chessMoveOrder`, `isNoisyChessMove`. A rulebook that says "normal chess" plus a short note on
  the pieces. Tests: rules sanity, a random-games test, bot plays legal moves.
- Online, bot, clocks, friends and share links need no changes: they work from the `Variant`.

### The 3D board (`apps/web/src/board3d/`)

- `Board3D` takes the same `BoardProps` as the 2D `Board`, so a page can swap one for the other.
  Loaded with `React.lazy`, so three.js is only downloaded when a 3D game opens.
- Scene: an 8x8 board on a wooden table, files and ranks along the edge, soft light from above.
  Square highlights match the 2D board: selected, legal moves (dots / rings), last move, red King
  square in check, checkers ringed, movable pieces outlined while in check.
- Camera: starts behind the player's army at a 3/4 angle (like the screenshots). Drag to orbit
  within limits (never under the board), pinch or wheel to zoom, a button to reset the view, and
  the board turns with **Flip**. A short drag is a tap, so tapping never fights the camera.
- Picking: a ray from the tap hits pieces and an invisible 8x8 grid; both report a square to
  `onSquareClick`.
- Board theme: uses the existing theme colours for squares (cream/green default, wooden option).

### Piece sets (plug-ins)

```ts
interface PieceSet {
  id: string;            // 'warriors'
  name: string;          // 'Warriors'
  /** Builds one piece as a group of named parts. Called once per piece and cached. */
  build(kind: Kind, color: Color): PieceModel;
  /** Animations, all promise-based so the board can sequence them. */
  move(piece: PieceModel, from: Vec3, to: Vec3): Animation;
  attack(attacker: PieceModel, target: Vec3, victim: PieceModel): Animation; // ranged or melee
  die(victim: PieceModel): Animation;                                          // fall + puff
  promote?(piece: PieceModel, into: Kind): Animation;
}
```

Sets live in `apps/web/src/board3d/sets/<id>/` and register in one list, like variants. A later
set built from glTF files implements the same interface.

**Warriors colours:** White = ivory and gold, Black = charcoal and red. Each piece is about
0.8 squares tall (King and Queen tallest, Swordsman shortest) and readable from above by its
silhouette: crown, bow, cannon barrel, horse head.

### Animation sequencing

- The game state is always the truth; the 3D scene catches up. When a new move arrives (yours,
  the opponent's or the bot's), the board plays: attacker moves/attacks, victim dies, attacker
  finishes on the square. Castling moves both King and Rook; en passant kills the pawn beside;
  promotion plays a sparkle and swaps the model.
- Moves are sent and clocks switch **at once**; the animation is only on screen.
- *(Builder's call, reviewed after the builder check.)* Captures always play in full; they are
  never cut off. Moves that arrive during an animation are **queued** on screen. When the scene is
  more than one move behind, queued moves play at triple speed until it catches up. Undo, new game,
  reconnect and joining mid-game snap the scene to the state.
- **Bot games:** the bot's move is played only after the previous animation has finished (on top
  of its existing minimum delay). The bot's clock runs during that wait, the person's doesn't, so
  the show never costs the person time. This is a small change in `useLocalGame`.
- Input always works on the real state, even while the scene is behind (premove is not added).
- *(Builder's call.)* On one screen with two people, the camera turns smoothly to the side to move
  after each move's animation, unless the player turned it by hand during that move. A setting
  "Turn camera each move" (on by default for one-screen games) switches this off. Online and bot
  games keep the camera on your side.
- `BoardProps` gets one optional prop with the full last move, so castling, en passant and
  promotion animate correctly; the 2D board ignores it.
- The existing **Animations** setting turns them off (pieces snap). In 1+0 games animations run at
  double speed. Players with "reduce motion" on start with animations off (already the default).
- Sounds: reuse the synthesized move/capture/check sounds, plus three new synth sounds (sword
  clang, bow twang, cannon boom), all under the existing sound switch.

### Phones and performance

- One shared geometry and material per part type; instanced where possible. Under 30k triangles
  for the full army.
- No shadows by default on phones (a soft round blob under each piece instead); real shadows on
  desktop. A "3D quality" setting: Low / High, chosen automatically from the device and changeable.
- Device pixel ratio capped at 2; the canvas stops rendering when nothing moves.
- If WebGL isn't available, the page shows the 2D board with a notice, and the game still works.

### Catalogue and page

- Card "3D Chess" with its own colour and a small **static image** of the pieces (rendered once and
  saved), so three.js never loads on the catalogue page.
- Page reuses `GameShell`, `GameActions`, `boardBars`, `CheckPanel`, `MoveList`, `ChoiceOverlay`
  (promotion), and the end-game dialog, so it behaves like the other modes. Extra controls: reset
  view, and a 2D / 3D switch for players who want to see the position plainly.

## Left to the builder

- Exact shapes, proportions and colours of each warrior, within the table above.
- Animation curves and timings, within "about 0.5 s moves, about 1.5 s captures".
- Whether to use drei helpers or plain three.js for each part.
- How the automatic quality choice is detected.

## Open for Yash

- Nothing blocking. Defaults Yash can change after seeing it: colours, camera angle, timings.
