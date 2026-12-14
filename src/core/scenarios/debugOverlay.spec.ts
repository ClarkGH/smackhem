import { describe, it, expect } from 'vitest';
import { createScenario } from '../../testing/scenario';
import { createDebugSettings, QUARTERS_PER_DAY } from '../settings/debugSettings';
import { World } from '../world';

describe('F3 debug overlay - scenario (stub platform)', () => {
    it('sends nothing until F3 is pressed', () => {
        const { debugOverlay, tick } = createScenario();

        tick(5);

        expect(debugOverlay.renderCount).toBe(0);
    });

    it('shows the world section while exploring, and no instance section', () => {
        const { debugOverlay, press } = createScenario();

        press({ toggleDebugHUD: true });

        const view = debugOverlay.lastView;
        expect(view?.gameMode).toBe('world_3d');
        expect(view?.world).not.toBeNull();
        expect(view?.instance).toBeNull();
    });

    it('sends a view every frame while shown', () => {
        const { debugOverlay, press, tick } = createScenario();
        press({ toggleDebugHUD: true });
        const before = debugOverlay.renderCount;

        tick(3);

        expect(debugOverlay.renderCount).toBe(before + 3);
    });

    it('hides once on a second F3, then sends nothing', () => {
        const { debugOverlay, press, tick } = createScenario();
        press({ toggleDebugHUD: true });

        press({ toggleDebugHUD: true });
        const afterHide = debugOverlay.renderCount;
        tick(5);

        expect(debugOverlay.lastView).toBeNull();
        expect(debugOverlay.renderCount).toBe(afterHide);
    });

    it('sends the clock\'s frame time, not the capped catch-up', () => {
        const { debugOverlay, press, frame } = createScenario();
        press({ toggleDebugHUD: true });

        frame(0.5);

        expect(debugOverlay.lastView?.stats.frameMs).toBe(500);
    });

    it('counts the chunks in the world as they load and unload', () => {
        const {
            debugOverlay, press, tick, addChunk, world,
        } = createScenario();
        press({ toggleDebugHUD: true });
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
        const { debugOverlay, press, addChunk } = createScenario({ mode: 'main_menu' });
        addChunk({});

        press({ toggleDebugHUD: true });

        expect(debugOverlay.lastView?.world).toBeNull();
        expect(debugOverlay.lastView?.stats.chunksLoaded).toBe(1);
    });

    it('draws the camera that gets drawn, and the clock time of day', () => {
        const { debugOverlay, gameLoop, press } = createScenario();

        press({ toggleDebugHUD: true });

        const world = debugOverlay.lastView?.world;
        const camera = gameLoop.getRenderCamera();
        expect(world?.cameraPosition).toEqual(camera.position);
        expect(world?.yaw).toBe(camera.yaw);
        expect(world?.pitch).toBe(camera.pitch);
        expect(world?.timeOfDay).toBe(gameLoop.getTimeOfDay());
    });

    it('sends the sun as a unit direction, not a position', () => {
        const { debugOverlay, press } = createScenario();

        press({ toggleDebugHUD: true });

        const sun = debugOverlay.lastView?.world?.sunDirection;
        expect(sun).toBeDefined();
        expect(Math.hypot(sun!.x, sun!.y, sun!.z)).toBeCloseTo(1, 6);
    });

    it.each([
        { hour: 0, caster: 'moon' },
        { hour: 12, caster: 'sun' },
    ])('says the $caster casts shadows at $hour:00', ({ hour, caster }) => {
        const debugSettings = createDebugSettings();
        debugSettings.timeOfDayQuarter = (hour / 24) * QUARTERS_PER_DAY;
        const { debugOverlay, press } = createScenario({ debugSettings });

        press({ toggleDebugHUD: true });

        const world = debugOverlay.lastView?.world;
        expect(world?.shadowCaster).toBe(caster);
        expect(world?.shadowStrength).toBeGreaterThan(0);
    });

    it('notices the current chunk finish loading while the camera stands in it', () => {
        const {
            debugOverlay, press, tick, addChunk,
        } = createScenario();
        press({ toggleDebugHUD: true });
        expect(debugOverlay.lastView?.world?.currentChunk).toEqual({ x: 0, z: 0, hasContent: false });

        addChunk({});
        tick();

        expect(debugOverlay.lastView?.world?.currentChunk.hasContent).toBe(true);
    });

    it('has no world section on the main menu', () => {
        const { debugOverlay, press } = createScenario({ mode: 'main_menu' });

        press({ toggleDebugHUD: true });

        expect(debugOverlay.lastView?.gameMode).toBe('main_menu');
        expect(debugOverlay.lastView?.world).toBeNull();
    });

    it('adds the instance section in the instance, at the circle', () => {
        const { debugOverlay, gameState, press } = createScenario();
        press({ toggleDebugHUD: true });

        press({ pause: true });

        expect(gameState.discrete.gameMode).toBe('instance_3d');
        expect(debugOverlay.lastView?.world).not.toBeNull();
        expect(debugOverlay.lastView?.instance?.position).toEqual(gameState.interpolated.instanceCharacterPosition);
    });

    it('stays up under the pause menu', () => {
        const { debugOverlay, gameState, press } = createScenario();
        press({ toggleDebugHUD: true });

        press({ menu: true });

        expect(gameState.discrete.isPaused).toBe(true);
        expect(debugOverlay.lastView).not.toBeNull();
    });
});
