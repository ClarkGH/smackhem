import { describe, it, expect } from 'vitest';
import DebugViewBuilder from './debugView';
import { createCamera } from './camera';
import { createGameState, type GameMode } from './gameState';
import { World, CHUNK_SIZE } from './world';
import EnvironmentSystem from './lighting/environment';

// The environment at noon, through the debug override
const noon = (): EnvironmentSystem => {
    const environment = new EnvironmentSystem();
    environment.update(createGameState(), 0.5);
    return environment;
};

const fillIn = (
    builder: DebugViewBuilder,
    mode: GameMode,
    x = 0,
    environment = noon(),
    level: 'stats' | 'full' = 'full',
) => {
    const camera = createCamera();
    camera.position.x = x;
    return builder.fill(createGameState(mode), camera, environment, new World(), 1 / 60, level, 'left');
};

describe('DebugViewBuilder', () => {
    it('fills the same view and sections every frame (M-1)', () => {
        const builder = new DebugViewBuilder();

        const first = fillIn(builder, 'world_3d');
        const firstWorld = first.world;
        const second = fillIn(builder, 'world_3d', 3);

        expect(second).toBe(first);
        expect(second.world).toBe(firstWorld);
        expect(second.world?.cameraPosition.x).toBe(3);
    });

    it('keeps a section to reuse after it was null', () => {
        const builder = new DebugViewBuilder();
        const world = fillIn(builder, 'world_3d').world;

        expect(fillIn(builder, 'battle_25djrpg').world).toBeNull();

        expect(fillIn(builder, 'world_3d').world).toBe(world);
    });

    it('copies the sun rather than holding the environment\'s vector', () => {
        const environment = noon();

        const view = fillIn(new DebugViewBuilder(), 'world_3d', 0, environment);

        expect(view.world?.sunDirection).toEqual(environment.lightDirection);
        expect(view.world?.sunDirection).not.toBe(environment.lightDirection);
    });

    it('takes the shadow caster and strength from the environment', () => {
        const environment = noon();

        const view = fillIn(new DebugViewBuilder(), 'world_3d', 0, environment);

        expect(view.world?.shadowCaster).toBe('sun');
        expect(view.world?.shadowStrength).toBe(environment.shadowStrength);
    });

    it('drops the world and instance sections at Stats, keeping them for Full', () => {
        const builder = new DebugViewBuilder();
        const world = fillIn(builder, 'instance_3d').world;

        const stats = fillIn(builder, 'instance_3d', 0, noon(), 'stats');
        expect(stats.level).toBe('stats');
        expect(stats.world).toBeNull();
        expect(stats.instance).toBeNull();
        expect(stats.stats.frameMs).toBeCloseTo(1000 / 60, 9);

        expect(fillIn(builder, 'instance_3d').world).toBe(world);
    });

    it('follows the camera into the next chunk', () => {
        const builder = new DebugViewBuilder();
        fillIn(builder, 'world_3d');

        const view = fillIn(builder, 'world_3d', CHUNK_SIZE);

        expect(view.world?.currentChunk.x).toBe(1);
    });

    it.each<GameMode>(['main_menu', 'game_over', 'scene_2d', 'battle_25djrpg'])('has no world or instance section in %s', (mode) => {
        const view = fillIn(new DebugViewBuilder(), mode);

        expect(view.gameMode).toBe(mode);
        expect(view.stats.frameMs).toBeCloseTo(1000 / 60, 9);
        expect(view.world).toBeNull();
        expect(view.instance).toBeNull();
    });
});
