import {
    describe,
    it,
    expect,
    beforeEach,
} from 'vitest';
import { createScenario, type Scenario } from '../../testing/scenario';
import { createDebugSettings } from '../settings/debugSettings';
import {
    INVESTIGATION_ROOM, SCENES, SCENE_DEPTH_SPEED, SCENE_ORDER_PLAYER, SCENE_PLAYER_HALF, SCENE_SPEED, SCENE_SPRITE_SIZE,
    SCENE_WIDTH_PX, SCENE_REACH, SCENE_LANE_TOLERANCE, blockedAt, fillDrawOrder, findSceneTarget, isShown, type Scene,
} from '../scene';
import { SCENE_MARKER_SPACING } from '../lighting/renderSystem';
import { dx, wrapX } from '../lane';
import { clearFlag, setFlag } from '../flags';
import type { Flags } from '../../types/common';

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
        scenario.press({ back: true });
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

        scenario.press({ back: true });
        expect(scenario.gameState.discrete.sceneId).toBeNull();
    });

    it('leaves on Back', () => {
        const scenario = createScenario({ debugSettings: createDebugSettings() });
        scenario.enterScene();
        expect(scenario.gameState.discrete.gameMode).toBe('scene_2d');

        scenario.press({ back: true });

        expect(scenario.gameState.discrete.gameMode).toBe('world_3d');
    });

    it('stays on Interact, with or without something to interact with', () => {
        const scenario = createScenario({ debugSettings: createDebugSettings() });
        const { discrete, interpolated } = scenario.gameState;
        scenario.enterScene();
        expect(discrete.interactTarget).toBeNull();

        scenario.press({ interact: true });
        expect(discrete.gameMode).toBe('scene_2d');

        const key = INVESTIGATION_ROOM.interactables.find((item) => item.id === 'debug_home.key')!.box;
        interpolated.scenePosition.x = key.center.x - key.half.x - SCENE_PLAYER_HALF.x;
        interpolated.scenePosition.z = key.center.z;
        scenario.tick();
        expect(discrete.interactTarget).toBe('debug_home.key');

        scenario.press({ interact: true });
        expect(discrete.gameMode).toBe('scene_2d');
    });

    // On the web, Escape sends both
    it('pauses instead of leaving when one press is both menu and Back', () => {
        const scenario = createScenario({ debugSettings: createDebugSettings() });
        scenario.enterScene();

        scenario.press({ menu: true, back: true });

        expect(scenario.gameState.discrete.isPaused).toBe(true);
        expect(scenario.gameState.discrete.gameMode).toBe('scene_2d');
    });

    it('is still in the scene after backing out of the pause menu', () => {
        const scenario = createScenario({ debugSettings: createDebugSettings() });
        scenario.enterScene();
        scenario.press({ menu: true });
        expect(scenario.gameState.discrete.isPaused).toBe(true);

        scenario.press({ back: true });
        // A few more, so a Back left over from the menu would show
        scenario.tick(5);

        expect(scenario.gameState.discrete.isPaused).toBe(false);
        expect(scenario.gameState.discrete.gameMode).toBe('scene_2d');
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

    // Spawning inside a box would let you walk through everything until you stepped clear
    it('spawns you clear of every box', () => {
        Object.values(SCENES).forEach((scene) => {
            expect(blockedAt(scene, {}, scene.spawn.position.x, scene.spawn.position.z)).toBe(false);
        });
    });

    it('gives each interactable its own id', () => {
        Object.values(SCENES).forEach((scene) => {
            const ids = scene.interactables.map((item) => item.id);
            expect(new Set(ids).size).toBe(ids.length);
        });
    });

    // Phase 1 has no height: everything stands on the floor, inside the lane
    it('stands every interactable on the floor, inside the ring and the lane\'s depth', () => {
        Object.values(SCENES).forEach((scene) => {
            scene.interactables.forEach(({ box: { center, half } }) => {
                expect(center.x).toBeGreaterThanOrEqual(0);
                expect(center.x).toBeLessThan(scene.ring);
                expect(center.y - half.y).toBe(0);
                expect(center.z - half.z).toBeGreaterThanOrEqual(0);
                expect(center.z + half.z).toBeLessThanOrEqual(scene.depth);
            });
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

    it('always shows something with no shownWhen', () => {
        const door = INVESTIGATION_ROOM.interactables.find((item) => item.id === 'debug_home.locked_door');

        expect(door?.shownWhen).toBeUndefined();
        expect(isShown(door!, {})).toBe(true);
        expect(isShown(door!, { 'debug_home.has_key': true, 'debug_home.unlocked': true })).toBe(true);
    });

    it('keeps the key gone once picked up, even after unlocking uses it up', () => {
        const key = INVESTIGATION_ROOM.interactables.find((item) => item.id === 'debug_home.key')!;
        const flags: Flags = {};
        expect(isShown(key, flags)).toBe(true);

        setFlag(flags, 'debug_home.has_key');
        expect(isShown(key, flags)).toBe(false);

        setFlag(flags, 'debug_home.unlocked');
        clearFlag(flags, 'debug_home.has_key');
        expect(isShown(key, flags)).toBe(false);
    });
});

describe('fillDrawOrder', () => {
    const standingAt = (id: string, z: number) => ({
        id, box: { center: { x: 1200, y: 10, z }, half: { x: 10, y: 10, z: 10 } },
    });
    // Out of z order on purpose, and one hidden until has_key
    const scene: Scene = {
        ...INVESTIGATION_ROOM,
        interactables: [
            standingAt('back_to_front.c', 150),
            { ...standingAt('back_to_front.a', 50), shownWhen: { requires: ['debug_home.has_key'] } },
            standingAt('back_to_front.b', 100),
        ],
    };

    it('lists shown items and you back to front by z', () => {
        const out: number[] = [];

        fillDrawOrder(out, scene, { 'debug_home.has_key': true }, 0);

        expect(out).toEqual([SCENE_ORDER_PLAYER, 1, 2, 0]);
    });

    it('leaves hidden items out', () => {
        const out: number[] = [];

        fillDrawOrder(out, scene, {}, 120);

        expect(out).toEqual([2, SCENE_ORDER_PLAYER, 0]);
    });

    it('puts you in front of an item at the same depth', () => {
        const out: number[] = [];

        fillDrawOrder(out, scene, {}, 100);

        expect(out).toEqual([2, SCENE_ORDER_PLAYER, 0]);
    });

    it('refills the same array, with nothing left over from the last frame', () => {
        const out = [7, 7, 7, 7, 7, 7];

        fillDrawOrder(out, scene, {}, 0);
        const first = out;
        fillDrawOrder(out, scene, {}, 200);

        expect(out).toBe(first);
        expect(out).toEqual([2, 0, SCENE_ORDER_PLAYER]);
    });
});

describe('blockedAt', () => {
    const post = { x: 10, y: 10, z: 100 };
    const half = { x: 10, y: 10, z: 10 };
    const scene: Scene = {
        ...INVESTIGATION_ROOM,
        interactables: [
            { id: 'blocked_at.post', box: { center: post, half } },
            {
                id: 'blocked_at.hidden',
                box: { center: { x: 1200, y: 10, z: 100 }, half },
                shownWhen: { requires: ['debug_home.has_key'] },
            },
        ],
    };
    const reachX = half.x + SCENE_PLAYER_HALF.x;
    const reachZ = half.z + SCENE_PLAYER_HALF.z;

    it('blocks your box where it overlaps an item\'s', () => {
        expect(blockedAt(scene, {}, post.x, post.z)).toBe(true);
        expect(blockedAt(scene, {}, post.x + reachX - 1, post.z)).toBe(true);
        expect(blockedAt(scene, {}, post.x, post.z + reachZ - 1)).toBe(true);
    });

    it('lets your box touch an item without being blocked', () => {
        expect(blockedAt(scene, {}, post.x + reachX, post.z)).toBe(false);
        expect(blockedAt(scene, {}, post.x, post.z - reachZ)).toBe(false);
    });

    // Plain subtraction would put the post a whole ring away
    it('blocks across the ring\'s seam', () => {
        expect(blockedAt(scene, {}, scene.ring - 5, post.z)).toBe(true);
    });

    it('never blocks on a hidden item', () => {
        expect(blockedAt(scene, {}, 1200, 100)).toBe(false);
        expect(blockedAt(scene, { 'debug_home.has_key': true }, 1200, 100)).toBe(true);
    });
});

describe('Bumping into things - scenario (stub platform)', () => {
    const key = INVESTIGATION_ROOM.interactables.find((item) => item.id === 'debug_home.key')!.box;
    // Where your middle is when your box's right edge meets the key's left edge
    const keyLeftStop = key.center.x - key.half.x - SCENE_PLAYER_HALF.x;
    const step = SCENE_SPEED / 60;
    let scenario: Scenario;

    beforeEach(() => {
        scenario = createScenario({ debugSettings: createDebugSettings() });
        scenario.enterScene();
        scenario.tick(120);
    });

    const standAt = (x: number, z: number): void => {
        const position = scenario.gameState.interpolated.scenePosition;
        position.x = x;
        position.z = z;
    };

    it('stops at the key instead of walking into it', () => {
        standAt(1400, key.center.z);

        scenario.input.setIntent({ move: { x: 1, y: 0 } });
        scenario.tick(60);

        const { x } = scenario.gameState.interpolated.scenePosition;
        expect(x).toBeLessThanOrEqual(keyLeftStop);
        expect(x).toBeGreaterThan(keyLeftStop - step);
    });

    it('slides along the key: blocked across, still moving into depth', () => {
        standAt(keyLeftStop - 1, key.center.z);

        scenario.input.setIntent({ move: { x: 1, y: 1 } });
        scenario.tick(3);

        const { x, z } = scenario.gameState.interpolated.scenePosition;
        expect(x).toBe(keyLeftStop - 1);
        expect(z).toBeLessThan(key.center.z);
    });

    it('walks straight past behind the key', () => {
        standAt(1400, key.center.z - key.half.z - SCENE_PLAYER_HALF.z - 20);

        scenario.input.setIntent({ move: { x: 1, y: 0 } });
        scenario.tick(60);

        expect(scenario.gameState.interpolated.scenePosition.x).toBeCloseTo(1400 + SCENE_SPEED);
    });

    it('walks through where the key was once you have it', () => {
        setFlag(scenario.gameState.discrete.flags, 'debug_home.has_key');
        standAt(1400, key.center.z);

        scenario.input.setIntent({ move: { x: 1, y: 0 } });
        scenario.tick(60);

        expect(scenario.gameState.interpolated.scenePosition.x).toBeCloseTo(1400 + SCENE_SPEED);
    });

    // Only knockback (0.5.0) can put you inside; until then, only a test can
    it('lets you walk out when you start inside the key', () => {
        standAt(key.center.x, key.center.z);

        scenario.input.setIntent({ move: { x: 1, y: 0 } });
        scenario.tick(10);

        expect(scenario.gameState.interpolated.scenePosition.x).toBeCloseTo(key.center.x + step * 10);
    });
});

describe('findSceneTarget', () => {
    const half = { x: 10, y: 10, z: 10 };
    const box = (id: string, x: number) => ({ id, box: { center: { x, y: 10, z: 100 }, half } });
    const sceneWith = (...interactables: Scene['interactables']): Scene => ({ ...INVESTIGATION_ROOM, interactables });
    const one = sceneWith(box('target.one', 1200));
    const at = (x: number, z = 100) => ({ x, y: 0, z });

    it('finds a box in front of you and within reach', () => {
        expect(findSceneTarget(at(1170), 1, one, {})?.id).toBe('target.one');
    });

    it('finds nothing behind you', () => {
        expect(findSceneTarget(at(1170), -1, one, {})).toBeNull();
    });

    it('reaches up to, not including, SCENE_REACH past the box\'s near edge', () => {
        const nearEdgeAtReach = 1200 - half.x - SCENE_REACH;

        expect(findSceneTarget(at(nearEdgeAtReach), 1, one, {})).toBeNull();
        expect(findSceneTarget(at(nearEdgeAtReach + 1), 1, one, {})?.id).toBe('target.one');
    });

    it('finds nothing outside your part of the lane', () => {
        const edge = 100 + SCENE_LANE_TOLERANCE + half.z;

        expect(findSceneTarget(at(1170, edge), 1, one, {})).toBeNull();
        expect(findSceneTarget(at(1170, edge - 1), 1, one, {})?.id).toBe('target.one');
    });

    // The farther one is listed first, so list order can't pass this
    it('picks the nearer of two boxes in front of you', () => {
        const two = sceneWith(box('target.far', 1220), box('target.near', 1200));

        expect(findSceneTarget(at(1170), 1, two, {})?.id).toBe('target.near');
    });

    it('never targets a hidden box', () => {
        const hidden = sceneWith({ ...box('target.hidden', 1200), shownWhen: { requires: ['debug_home.has_key'] } });

        expect(findSceneTarget(at(1170), 1, hidden, {})).toBeNull();
        expect(findSceneTarget(at(1170), 1, hidden, { 'debug_home.has_key': true })?.id).toBe('target.hidden');
    });

    it('reaches across the ring\'s seam', () => {
        const nearSeam = sceneWith(box('target.seam', 10));

        expect(findSceneTarget(at(nearSeam.ring - 20), 1, nearSeam, {})?.id).toBe('target.seam');
    });
});

describe('Targeting - scenario (stub platform)', () => {
    const key = INVESTIGATION_ROOM.interactables.find((item) => item.id === 'debug_home.key')!.box;
    let scenario: Scenario;

    beforeEach(() => {
        scenario = createScenario({ debugSettings: createDebugSettings() });
        scenario.enterScene();
        scenario.tick(120);
    });

    it('targets the key once you walk up to it, facing it', () => {
        const position = scenario.gameState.interpolated.scenePosition;
        position.x = 1400;
        position.z = key.center.z;

        scenario.input.setIntent({ move: { x: 1, y: 0 } });
        scenario.tick(60);

        expect(scenario.gameState.discrete.interactTarget).toBe('debug_home.key');
    });

    it('stops targeting it when you turn around', () => {
        const position = scenario.gameState.interpolated.scenePosition;
        position.x = key.center.x - key.half.x - SCENE_PLAYER_HALF.x;
        position.z = key.center.z;
        scenario.gameState.discrete.sceneFacing = 1;
        scenario.tick();
        // Targeted first, so the turn is what clears it
        expect(scenario.gameState.discrete.interactTarget).toBe('debug_home.key');

        scenario.input.setIntent({ move: { x: -1, y: 0 } });
        scenario.tick();

        expect(scenario.gameState.discrete.interactTarget).toBeNull();
    });

    // Facing is only left or right, so a door on the back wall has to work from straight in front of it
    it('targets the door from straight in front of it, facing either way', () => {
        const door = INVESTIGATION_ROOM.interactables.find((item) => item.id === 'debug_home.locked_door')!.box;
        const { discrete, interpolated } = scenario.gameState;
        interpolated.scenePosition.x = door.center.x;
        interpolated.scenePosition.z = door.center.z + door.half.z + SCENE_PLAYER_HALF.z;

        discrete.sceneFacing = 1;
        scenario.tick();
        expect(discrete.interactTarget).toBe('debug_home.locked_door');

        discrete.sceneFacing = -1;
        scenario.tick();
        expect(discrete.interactTarget).toBe('debug_home.locked_door');
    });

    it('stops targeting the key once you have it', () => {
        const position = scenario.gameState.interpolated.scenePosition;
        position.x = key.center.x - key.half.x - SCENE_PLAYER_HALF.x;
        position.z = key.center.z;
        scenario.gameState.discrete.sceneFacing = 1;
        scenario.tick();
        expect(scenario.gameState.discrete.interactTarget).toBe('debug_home.key');

        setFlag(scenario.gameState.discrete.flags, 'debug_home.has_key');
        scenario.tick();

        expect(scenario.gameState.discrete.interactTarget).toBeNull();
    });
});
