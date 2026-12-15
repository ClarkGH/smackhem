import type { GameMode, GameState } from './gameState';
import type { PlayerIntent } from '../services/input';

// This tick's look in radians, already scaled by sensitivity and invert
export interface LookDelta {
    yaw: number;
    pitch: number;
}

/**
 * What a game mode plugs into the loop with. A tick runs one mode's system: the one for the mode it began in.
 * Pause and conversations sit over every mode, so GameLoop checks them first and this isn't called.
 */
export interface ModeSystem {
    // May change gameMode. The new mode's first update is the next tick.
    update(dt: number, gameState: GameState, intent: Readonly<PlayerIntent>, look: Readonly<LookDelta>): void;
}

// Every mode needs an entry, so a new GameMode without a system doesn't compile. Two modes can share one.
export type ModeTable = Readonly<Record<GameMode, ModeSystem>>;
