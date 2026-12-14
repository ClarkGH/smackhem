import { describe, it, expect } from 'vitest';
import World3DSystem from './world3D';
import { createCamera, PLAYER_RADIUS } from './camera';
import { createCollisionContext } from './collision';
import { TypeSafeEventBus, type GameEvent } from './events';
import { createGameState } from './gameState';
import { World } from './world';
import { ChunkLoader } from './chunkLoader';
import { DAY_STARTS_AT } from './lighting/environment';
import type { PlayerIntent } from '../services/input';
import NullRenderer from '../platforms/stub/nullRenderer';

const DT = 1 / 60;
const STILL = { yaw: 0, pitch: 0 };

const intent = (moveY = 0): PlayerIntent => ({
    move: { x: 0, y: moveY }, look: { yaw: 0, pitch: 0 }, toggleCamera: false,
});

const setup = () => {
    const camera = createCamera();
    const world = new World();
    const eventBus = new TypeSafeEventBus();
    const system = new World3DSystem(camera, world, createCollisionContext(), eventBus);
    const gameState = createGameState('world_3d');
    system.syncCamera(gameState);
    return {
        camera, world, eventBus, system, gameState,
    };
};

describe('World3DSystem', () => {
    it('announces the day once, on the tick the clock crosses dawn', () => {
        const { eventBus, system, gameState } = setup();
        const phases: GameEvent[] = [];
        eventBus.subscribe('day_phase_changed', (e) => { phases.push(e); });
        // Less than one tick before dawn
        gameState.timeOfDay = DAY_STARTS_AT - 1e-5;

        system.update(DT, gameState, intent(), STILL);
        system.update(DT, gameState, intent(), STILL);
        eventBus.flush();

        expect(phases).toEqual([{ type: 'day_phase_changed', phase: 'day' }]);
    });

    it('stops pitch just short of straight up and down, and keeps the look in state', () => {
        const { camera, system, gameState } = setup();

        system.update(DT, gameState, intent(), { yaw: 0.5, pitch: -10 });
        expect(camera.pitch).toBeLessThan(Math.PI / 2);
        expect(camera.pitch).toBeGreaterThan(Math.PI / 2 - 0.1);

        system.update(DT, gameState, intent(), { yaw: 0, pitch: 20 });
        expect(camera.pitch).toBeGreaterThan(-Math.PI / 2);
        expect(camera.pitch).toBeLessThan(-Math.PI / 2 + 0.1);

        expect(gameState.interpolated.cameraYaw).toBe(0.5);
        expect(gameState.interpolated.cameraPitch).toBe(camera.pitch);
    });

    it('walks into a wall and stops at it, with the interactor following', () => {
        const {
            camera, world, system, gameState,
        } = setup();
        // A unit cube 3 ahead (yaw 0 faces -z), its near face at z = -2.5
        const cube = {
            type: 'cube', pos: [0, 0, -3], scale: 1, color: [1, 1, 1],
        };
        const json = JSON.stringify({ version: 2, id: World.getChunkID(0, 0), meshes: [cube] });
        world.addChunk(new ChunkLoader().loadChunkFromJSON(json, 0, 0, new NullRenderer()));

        for (let i = 0; i < 120; i += 1) system.update(DT, gameState, intent(1), STILL);

        expect(camera.position.z).toBeGreaterThanOrEqual(-2.5 + PLAYER_RADIUS - 1e-6);
        expect(camera.position.z).toBeLessThan(-2);
        expect(gameState.interpolated.cameraPosition).toEqual(camera.position);
        expect(system.interactor.position).toEqual(camera.position);
        expect(system.interactor.facing).toBe(camera.yaw);
    });

    it('syncs the camera from state in place, keeping its position object', () => {
        const { camera, system, gameState } = setup();
        const position = camera.position;
        gameState.interpolated.cameraPosition.x = 7;
        gameState.interpolated.cameraYaw = 1.25;

        system.syncCamera(gameState);

        expect(camera.position).toBe(position);
        expect(camera.position.x).toBe(7);
        expect(camera.yaw).toBe(1.25);
    });
});
