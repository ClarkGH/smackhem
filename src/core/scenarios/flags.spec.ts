import { describe, it, expect } from 'vitest';
import { createScenario } from '../../testing/scenario';
import { createDebugSettings } from '../settings/debugSettings';
import { hasFlag, setFlag } from '../flags';

describe('Flags - scenario (stub platform)', () => {
    it('starts a game with none set', () => {
        const scenario = createScenario({ debugSettings: createDebugSettings() });

        expect(scenario.gameState.discrete.flags).toEqual({});
    });

    // Game-wide: a flag set in one mode is still there in the next
    it('keeps them through the 2D scene and the instance, in and out', () => {
        const scenario = createScenario({ debugSettings: createDebugSettings() });
        const { gameState, press, tick } = scenario;
        setFlag(gameState.discrete.flags, 'debug_home.has_key');
        // The flag is really there, so the checks below mean something
        expect(hasFlag(gameState.discrete.flags, 'debug_home.has_key')).toBe(true);

        scenario.enterScene();
        expect(gameState.discrete.gameMode).toBe('scene_2d');
        press({ interact: true });
        expect(gameState.discrete.gameMode).toBe('world_3d');
        expect(hasFlag(gameState.discrete.flags, 'debug_home.has_key')).toBe(true);

        press({ pause: true });
        expect(gameState.discrete.gameMode).toBe('instance_3d');
        press({ pause: true });
        tick(120);
        expect(gameState.discrete.gameMode).toBe('world_3d');
        expect(hasFlag(gameState.discrete.flags, 'debug_home.has_key')).toBe(true);
    });

    it('starts the next New Game with none, after quitting a run that set some', () => {
        const scenario = createScenario({ debugSettings: createDebugSettings() });
        const {
            gameState, press, click, tick,
        } = scenario;
        setFlag(gameState.discrete.flags, 'debug_home.unlocked');
        expect(hasFlag(gameState.discrete.flags, 'debug_home.unlocked')).toBe(true);

        press({ menu: true });
        click('Quit to Main Menu');
        click('Yes, quit');
        tick();
        press({ interact: true }); // New Game

        expect(gameState.discrete.gameMode).toBe('world_3d');
        expect(gameState.discrete.flags).toEqual({});
    });
});
