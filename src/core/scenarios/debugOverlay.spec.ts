import { describe, it, expect } from 'vitest';
import { createScenario, type ScenarioOptions } from '../../testing/scenario';
import { createDebugSettings, QUARTERS_PER_DAY, type DebugSettings } from '../settings/debugSettings';
import { World } from '../world';

// A dev build: DebugSettings and the overlay together, as main.ts sets them up
const devScenario = (options: ScenarioOptions = {}) => {
    const debugSettings = options.debugSettings ?? createDebugSettings();
    return { ...createScenario({ ...options, debugSettings }), debugSettings };
};

// F3 twice: Off -> Stats -> Full
const showFull = (options: ScenarioOptions = {}) => {
    const scenario = devScenario(options);
    scenario.press({ toggleDebugHUD: true });
    scenario.press({ toggleDebugHUD: true });
    return scenario;
};

const atHour = (hour: number): DebugSettings => {
    const debugSettings = createDebugSettings();
    debugSettings.timeOfDayQuarter = (hour / 24) * QUARTERS_PER_DAY;
    return debugSettings;
};

describe('F3 debug overlay - scenario (stub platform)', () => {
    it('sends nothing until F3 is pressed', () => {
        const { debugOverlay, tick } = devScenario();

        tick(5);

        expect(debugOverlay.renderCount).toBe(0);
    });

    it('steps Off -> Stats -> Full -> Off', () => {
        const { debugOverlay, debugSettings, press } = devScenario();

        press({ toggleDebugHUD: true });
        expect(debugSettings?.hudLevel).toBe('stats');
        expect(debugOverlay.lastView?.level).toBe('stats');

        press({ toggleDebugHUD: true });
        expect(debugSettings?.hudLevel).toBe('full');
        expect(debugOverlay.lastView?.level).toBe('full');

        press({ toggleDebugHUD: true });
        expect(debugSettings?.hudLevel).toBe('off');
        expect(debugOverlay.lastView).toBeNull();
    });

    it('does nothing on F3 without DebugSettings, as in a release build', () => {
        const { debugOverlay, press } = createScenario();

        press({ toggleDebugHUD: true });

        expect(debugOverlay.renderCount).toBe(0);
    });

    it('sends only the stats at Stats, even while exploring', () => {
        const { debugOverlay, press } = devScenario();

        press({ toggleDebugHUD: true });

        const view = debugOverlay.lastView;
        expect(view?.gameMode).toBe('world_3d');
        expect(view?.stats.frameMs).toBeGreaterThan(0);
        expect(view?.world).toBeNull();
        expect(view?.instance).toBeNull();
    });

    it('sends no instance section at Stats in the instance', () => {
        const { debugOverlay, gameState, press } = devScenario();
        press({ toggleDebugHUD: true });

        press({ pause: true });

        expect(gameState.discrete.gameMode).toBe('instance_3d');
        expect(debugOverlay.lastView?.instance).toBeNull();
    });

    it('shows the world section at Full while exploring, and no instance section', () => {
        const { debugOverlay } = showFull();

        const view = debugOverlay.lastView;
        expect(view?.gameMode).toBe('world_3d');
        expect(view?.world).not.toBeNull();
        expect(view?.instance).toBeNull();
    });

    it('sends a view every frame while shown', () => {
        const { debugOverlay, tick } = showFull();
        const before = debugOverlay.renderCount;

        tick(3);

        expect(debugOverlay.renderCount).toBe(before + 3);
    });

    it('hides once when stepped back to Off, then sends nothing', () => {
        const { debugOverlay, press, tick } = showFull();

        press({ toggleDebugHUD: true });
        const afterHide = debugOverlay.renderCount;
        tick(5);

        expect(debugOverlay.lastView).toBeNull();
        expect(debugOverlay.renderCount).toBe(afterHide);
    });

    it('sends the clock\'s frame time, not the capped catch-up', () => {
        const { debugOverlay, frame } = showFull();

        frame(0.5);

        expect(debugOverlay.lastView?.stats.frameMs).toBe(500);
    });

    it('counts the chunks in the world as they load and unload', () => {
        const {
            debugOverlay, tick, addChunk, world,
        } = showFull();
        expect(debugOverlay.lastView?.stats.chunksLoaded).toBe(0);

        addChunk({}, 0, 0);
        addChunk({}, 1, 0);
        tick();
        expect(debugOverlay.lastView?.stats.chunksLoaded).toBe(2);

        world.removeChunk(World.getChunkID(1, 0));
        tick();
        expect(debugOverlay.lastView?.stats.chunksLoaded).toBe(1);
    });

    it('sends the chunk count in modes with no world section', () => {
        const { debugOverlay, addChunk, tick } = showFull({ mode: 'main_menu' });

        addChunk({});
        tick();

        expect(debugOverlay.lastView?.world).toBeNull();
        expect(debugOverlay.lastView?.stats.chunksLoaded).toBe(1);
    });

    it('draws the camera that gets drawn, and the clock time of day', () => {
        const { debugOverlay, gameLoop } = showFull();

        const world = debugOverlay.lastView?.world;
        const camera = gameLoop.getRenderCamera();
        expect(world?.cameraPosition).toEqual(camera.position);
        expect(world?.yaw).toBe(camera.yaw);
        expect(world?.pitch).toBe(camera.pitch);
        expect(world?.timeOfDay).toBe(gameLoop.getTimeOfDay());
    });

    it('sends the sun as a unit direction, not a position', () => {
        const { debugOverlay } = showFull();

        const sun = debugOverlay.lastView?.world?.sunDirection;
        expect(sun).toBeDefined();
        expect(Math.hypot(sun!.x, sun!.y, sun!.z)).toBeCloseTo(1, 6);
    });

    it.each([
        { hour: 0, caster: 'moon' },
        { hour: 12, caster: 'sun' },
    ])('says the $caster casts shadows at $hour:00', ({ hour, caster }) => {
        const { debugOverlay } = showFull({ debugSettings: atHour(hour) });

        const world = debugOverlay.lastView?.world;
        expect(world?.shadowCaster).toBe(caster);
        expect(world?.shadowStrength).toBeGreaterThan(0);
    });

    it('notices the current chunk finish loading while the camera stands in it', () => {
        const { debugOverlay, tick, addChunk } = showFull();
        expect(debugOverlay.lastView?.world?.currentChunk).toEqual({ x: 0, z: 0, hasContent: false });

        addChunk({});
        tick();

        expect(debugOverlay.lastView?.world?.currentChunk.hasContent).toBe(true);
    });

    it('has no world section on the main menu', () => {
        const { debugOverlay } = showFull({ mode: 'main_menu' });

        expect(debugOverlay.lastView?.gameMode).toBe('main_menu');
        expect(debugOverlay.lastView?.world).toBeNull();
    });

    it('adds the instance section in the instance, at the circle', () => {
        const { debugOverlay, gameState, press } = showFull();

        press({ pause: true });

        expect(gameState.discrete.gameMode).toBe('instance_3d');
        expect(debugOverlay.lastView?.world).not.toBeNull();
        expect(debugOverlay.lastView?.instance?.position).toEqual(gameState.interpolated.instanceCharacterPosition);
    });

    it('stays up under the pause menu', () => {
        const { debugOverlay, gameState, press } = showFull();

        press({ menu: true });

        expect(gameState.discrete.isPaused).toBe(true);
        expect(debugOverlay.lastView).not.toBeNull();
    });
});
