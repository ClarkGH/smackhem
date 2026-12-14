import {
    describe,
    it,
    expect,
    beforeEach,
} from 'vitest';
import { createScenario, type Scenario } from '../../testing/scenario';
import { createDebugSettings } from '../settings/debugSettings';
import {
    INVESTIGATION_ROOM, SCENES, SCENE_DEPTH_SPEED, SCENE_SPEED, SCENE_SPRITE_SIZE, SCENE_WIDTH_PX,
} from '../scene';
import { SCENE_MARKER_SPACING } from '../lighting/renderSystem';
import { dx, wrapX } from '../lane';

const { ring, depth, spawn } = INVESTIGATION_ROOM;

describe('2D scene movement - scenario (stub platform)', () => {
    let scenario: Scenario;

    beforeEach(() => {
        scenario = createScenario({ debugSettings: createDebugSettings() });
        scenario.enterScene();
        // Let the entry transition finish
        scenario.tick(120);
    });

    it('walks SCENE_SPEED units along the ring in a second of ticks', () => {
        const { gameState, input, tick } = scenario;
        const startX = gameState.interpolated.scenePosition.x;

        input.setIntent({ move: { x: 1, y: 0 } });
        tick(60);

        expect(dx(gameState.interpolated.scenePosition.x, startX, ring)).toBeCloseTo(SCENE_SPEED);
    });

    it('walks into depth slower than across: up is away, towards the back', () => {
        const { gameState, input, tick } = scenario;
        const start = { ...gameState.interpolated.scenePosition };

        // Half a second, so it can't reach the back edge from the middle
        input.setIntent({ move: { x: 0, y: 1 } });
        tick(30);

        const { x, z } = gameState.interpolated.scenePosition;
        expect(start.z - z).toBeCloseTo(SCENE_SPEED * SCENE_DEPTH_SPEED * 0.5);
        expect(x).toBe(start.x);
    });

    it('stops at the back and the front of the lane', () => {
        const { gameState, input, tick } = scenario;

        input.setIntent({ move: { x: 0, y: 1 } });
        tick(300);
        expect(gameState.interpolated.scenePosition.z).toBe(0);

        input.setIntent({ move: { x: 0, y: -1 } });
        tick(300);
        expect(gameState.interpolated.scenePosition.z).toBe(depth);
    });

    it('walks across the seam both ways, staying on the ring', () => {
        const { gameState, input, tick } = scenario;
        const position = gameState.interpolated.scenePosition;
        const step = (SCENE_SPEED * 10) / 60;

        position.x = ring - 5;
        input.setIntent({ move: { x: 1, y: 0 } });
        tick(10);
        expect(position.x).toBeCloseTo(wrapX(ring - 5 + step, ring));

        position.x = 5;
        input.setIntent({ move: { x: -1, y: 0 } });
        tick(10);
        expect(position.x).toBeCloseTo(wrapX(5 - step, ring));
    });

    it('stays on the floor', () => {
        const { gameState, input, tick } = scenario;

        input.setIntent({ move: { x: 1, y: 1 } });
        tick(30);

        expect(gameState.interpolated.scenePosition.y).toBe(0);
    });

    it('faces the way it last walked across, keeping it standing still or walking into depth', () => {
        const { gameState, input, tick } = scenario;

        input.setIntent({ move: { x: -1, y: 0 } });
        tick();
        expect(gameState.discrete.sceneFacing).toBe(-1);

        input.setIntent({ move: { x: 0, y: 1 } });
        tick();
        expect(gameState.discrete.sceneFacing).toBe(-1);

        input.setIntent({ move: { x: 0, y: 0 } });
        tick();
        expect(gameState.discrete.sceneFacing).toBe(-1);

        input.setIntent({ move: { x: 1, y: 0 } });
        tick();
        expect(gameState.discrete.sceneFacing).toBe(1);
    });
});

describe('2D scene entry - scenario (stub platform)', () => {
    // Nothing on screen shows the transition yet, so holding input through it looked like a hang
    it('walks straight away, while the entry transition still runs', () => {
        const scenario = createScenario({ debugSettings: createDebugSettings() });
        scenario.enterScene();
        const { gameState, input, tick } = scenario;
        const startX = gameState.interpolated.scenePosition.x;

        input.setIntent({ move: { x: 1, y: 0 } });
        tick();

        expect(gameState.discrete.sceneIsTransitioning).toBe(true);
        expect(dx(gameState.interpolated.scenePosition.x, startX, ring)).toBeGreaterThan(0);
    });

    it('starts at the spawn, facing its way, on every entry, not only the first', () => {
        const scenario = createScenario({ debugSettings: createDebugSettings() });
        const { gameState, input, tick } = scenario;
        scenario.enterScene();
        expect(gameState.interpolated.scenePosition).toEqual(spawn.position);
        expect(gameState.discrete.sceneFacing).toBe(spawn.facing);

        // Wander off, turn round, leave
        input.setIntent({ move: { x: -1, y: 1 } });
        tick(30);
        input.setIntent({ move: { x: 0, y: 0 } });
        scenario.press({ interact: true });
        expect(gameState.discrete.gameMode).toBe('world_3d');

        scenario.enterScene();

        expect(gameState.interpolated.scenePosition).toEqual(spawn.position);
        expect(gameState.discrete.sceneFacing).toBe(spawn.facing);
    });

    it('knows which scene you\'re in, and forgets it when you leave', () => {
        const scenario = createScenario({ debugSettings: createDebugSettings() });
        expect(scenario.gameState.discrete.sceneId).toBeNull();

        scenario.enterScene();
        expect(scenario.gameState.discrete.sceneId).toBe(INVESTIGATION_ROOM.id);

        scenario.press({ interact: true });
        expect(scenario.gameState.discrete.sceneId).toBeNull();
    });

    it('copies the spawn in, so walking never moves the spawn itself', () => {
        const scenario = createScenario({ debugSettings: createDebugSettings() });
        const before = { ...spawn.position };
        scenario.enterScene();

        scenario.input.setIntent({ move: { x: 1, y: 1 } });
        scenario.tick(30);

        expect(spawn.position).toEqual(before);
    });
});

describe('Every scene', () => {
    // Otherwise the floor lines bunch up or gap where the ring joins
    it('has a ring the floor lines divide evenly', () => {
        Object.values(SCENES).forEach((scene) => {
            expect(scene.ring % SCENE_MARKER_SPACING).toBe(0);
        });
    });

    it('is listed under its own id', () => {
        Object.entries(SCENES).forEach(([id, scene]) => {
            expect(scene.id).toBe(id);
        });
    });
});

describe('The investigation room', () => {
    // Drawn once at dx from the camera, so a shorter ring would pop a sprite from one edge to the other
    it('has a ring at least the game area plus the widest sprite', () => {
        expect(ring).toBeGreaterThanOrEqual(SCENE_WIDTH_PX + SCENE_SPRITE_SIZE);
    });

    it('spawns you on the lane', () => {
        expect(spawn.position.x).toBeGreaterThanOrEqual(0);
        expect(spawn.position.x).toBeLessThan(ring);
        expect(spawn.position.y).toBe(0);
        expect(spawn.position.z).toBeGreaterThanOrEqual(0);
        expect(spawn.position.z).toBeLessThanOrEqual(depth);
    });
});
