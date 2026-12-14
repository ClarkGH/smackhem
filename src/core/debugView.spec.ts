import { describe, it, expect } from 'vitest';
import DebugViewBuilder from './debugView';
import { createCamera } from './camera';
import { createGameState, type GameMode } from './gameState';
import { World, CHUNK_SIZE } from './world';

const SUN = { x: 0, y: 1, z: 0 };

const fillIn = (builder: DebugViewBuilder, mode: GameMode, x = 0) => {
    const camera = createCamera();
    camera.position.x = x;
    return builder.fill(createGameState(mode), camera, SUN, 0.5, new World());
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

    it('copies the sun rather than holding the caller\'s vector', () => {
        const builder = new DebugViewBuilder();

        const view = fillIn(builder, 'world_3d');

        expect(view.world?.sunDirection).toEqual(SUN);
        expect(view.world?.sunDirection).not.toBe(SUN);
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
        expect(view.world).toBeNull();
        expect(view.instance).toBeNull();
    });
});
