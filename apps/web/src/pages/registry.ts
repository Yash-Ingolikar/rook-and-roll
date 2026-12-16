/**
 * Which page draws which variant. Add a line here when you add a variant (see docs/adding-a-variant.md).
 * Every page takes a `GameController`, so the same page serves local and online games.
 */
import type { GameController } from '../game/controller';
import { Chess3DGame } from './Chess3DGame';
import { EvolutionGame } from './EvolutionGame';
import { TerritoryGame } from './TerritoryGame';
import { UnoGame } from './UnoGame';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type GamePage = (props: { game: GameController<any, any> }) => React.ReactNode;

export const GAME_PAGES: Record<string, GamePage> = {
  evolution: EvolutionGame,
  uno: UnoGame,
  territory: TerritoryGame,
  chess3d: Chess3DGame,
};
