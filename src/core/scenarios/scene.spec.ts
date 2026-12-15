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
    SCENE_WIDTH_PX, SCENE_REACH, SCENE_LANE_TOLERANCE, blockedAt, fillDrawOrder, findSceneState, findSceneTarget, isShown,
    type Scene, type SceneInteractable,
} from '../scene';
import { SCENE_BACK_Y, SCENE_MARKER_SPACING } from '../lighting/renderSystem';
import { dx, wrapX } from '../lane';
import { layerRing } from '../parallax';
import { clearFlag, hasFlag, setFlag } from '../flags';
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
        scenario.leaveScene();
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

        scenario.leaveScene();
        expect(scenario.gameState.discrete.sceneId).toBeNull();
    });

    it('stays on Back, since the door is the way out', () => {
        const scenario = createScenario({ debugSettings: createDebugSettings() });
        scenario.enterScene();
        expect(scenario.gameState.discrete.gameMode).toBe('scene_2d');

        scenario.press({ back: true });

        expect(scenario.gameState.discrete.gameMode).toBe('scene_2d');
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

describe('Entering through an entrance - scenario (stub platform)', () => {
    const atTheDoor = (sceneId: string = INVESTIGATION_ROOM.id): Scenario => {
        const scenario = createScenario();
        scenario.addChunk({
            entrances: [{
                id: 'door', pos: [2, 0, -2.5], size: 1, line: 'Go in?', sceneId,
            }],
        });
        // Off the origin and turned, so coming back there isn't just the starting view
        const { interpolated } = scenario.gameState;
        interpolated.cameraPosition.x = 2;
        interpolated.cameraPosition.z = -1;
        interpolated.cameraYaw = 0.2;
        interpolated.cameraPitch = 0.1;
        scenario.tick();
        expect(scenario.gameState.discrete.interactTarget).toBe('door');
        return scenario;
    };

    const sayYes = ({ press, tick }: Scenario): void => {
        press({ interact: true });
        press({ interact: true });
        tick();
    };

    it('enters on Yes, at the spawn, with nothing left open', () => {
        const scenario = atTheDoor();
        const { discrete, interpolated } = scenario.gameState;

        sayYes(scenario);

        expect(discrete.gameMode).toBe('scene_2d');
        expect(discrete.sceneId).toBe(INVESTIGATION_ROOM.id);
        expect(discrete.activeSpeech).toBeNull();
        expect(discrete.interactTarget).toBeNull();
        expect(interpolated.scenePosition).toEqual(spawn.position);
    });

    it('stays out on No', () => {
        const scenario = atTheDoor();
        scenario.press({ interact: true });

        scenario.press({ back: true });
        scenario.tick(5);

        expect(scenario.gameState.discrete.gameMode).toBe('world_3d');
    });

    it('comes back out where you stood, still facing the door, which asks again on its own press', () => {
        const scenario = atTheDoor();
        const { discrete, interpolated } = scenario.gameState;
        const { cameraYaw, cameraPitch } = interpolated;
        const cameraPosition = { ...interpolated.cameraPosition };
        sayYes(scenario);

        scenario.leaveScene();
        scenario.tick(5);

        expect(interpolated).toMatchObject({ cameraPosition, cameraYaw, cameraPitch });
        expect(discrete.activeSpeech).toBeNull();
        expect(discrete.interactTarget).toBe('door');

        sayYes(scenario);
        expect(discrete.gameMode).toBe('scene_2d');
    });

    it('enters the entrance\'s own scene', () => {
        // Only one scene exists so far, so this adds a second
        const rooms = SCENES as Record<string, Scene>;
        rooms['test.attic'] = { ...INVESTIGATION_ROOM, id: 'test.attic' as Scene['id'], spawn: { position: { x: 50, y: 0, z: 60 }, facing: -1 } };
        try {
            const scenario = atTheDoor('test.attic');

            sayYes(scenario);

            expect(scenario.gameState.discrete.sceneId).toBe('test.attic');
            expect(scenario.gameState.interpolated.scenePosition).toEqual({ x: 50, y: 0, z: 60 });
            expect(scenario.gameState.discrete.sceneFacing).toBe(-1);
        } finally {
            delete rooms['test.attic'];
        }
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

    it('keeps every backdrop block on its layer\'s own ring and under the top of the screen', () => {
        Object.values(SCENES).forEach((scene) => {
            expect(scene.backdrop.length).toBeGreaterThan(0);
            scene.backdrop.forEach(({ scroll, blocks }) => {
                expect(scroll).toBeGreaterThan(0);
                blocks.forEach(({ x, width, height }) => {
                    expect(x).toBeGreaterThanOrEqual(0);
                    expect(x).toBeLessThan(layerRing(scene.ring, scroll));
                    expect(width).toBeGreaterThan(0);
                    expect(width).toBeLessThanOrEqual(layerRing(scene.ring, scroll));
                    expect(height).toBeGreaterThan(0);
                    expect(height).toBeLessThanOrEqual(SCENE_BACK_Y);
                });
            });
        });
    });

    // Toward the back, a shadow would hide behind its own box
    it('casts shadows toward the front', () => {
        Object.values(SCENES).forEach((scene) => {
            expect(scene.light.length).toBeGreaterThan(0);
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

    // Otherwise some mix of flags leaves Interact doing nothing, with no error
    it('ends every interactable\'s states in an empty match', () => {
        Object.values(SCENES).forEach((scene) => {
            scene.interactables.forEach(({ states }) => {
                const last = states[states.length - 1];
                expect(last).toBeDefined();
                expect(last.requires ?? []).toEqual([]);
                expect(last.excludes ?? []).toEqual([]);
            });
        });
    });

    // Both are optional, so the types can't catch a state that does nothing you can see
    it('gives every state a line or an action', () => {
        Object.values(SCENES).forEach((scene) => {
            scene.interactables.forEach(({ id, states }) => {
                states.forEach(({ line, action }, i) => {
                    expect(Boolean(line) || action !== undefined, `${id}, state ${i}`).toBe(true);
                });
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

describe('findSceneState', () => {
    const itemWith = (...states: SceneInteractable['states']): SceneInteractable => ({
        id: 'state.item', box: { center: { x: 0, y: 10, z: 100 }, half: { x: 10, y: 10, z: 10 } }, states,
    });
    const needsKey = { requires: ['debug_home.has_key'], line: 'needs the key' } as const;
    const fallback = { line: 'fallback' };

    it('picks the first state that matches, even when a later one does too', () => {
        const item = itemWith(needsKey, fallback);

        expect(findSceneState(item, { 'debug_home.has_key': true })).toBe(needsKey);
    });

    it('falls through states that don\'t match', () => {
        const item = itemWith(needsKey, fallback);

        expect(findSceneState(item, {})).toBe(fallback);
    });

    it('is null when nothing matches', () => {
        expect(findSceneState(itemWith(needsKey), {})).toBeNull();
    });
});

// By what a state does, never by its line: the lines are placeholders
describe('The investigation room\'s states', () => {
    const itemCalled = (id: string): SceneInteractable => INVESTIGATION_ROOM.interactables.find((item) => item.id === id)!;

    it('gives you the key', () => {
        expect(findSceneState(itemCalled('debug_home.key'), {})?.sets).toEqual(['debug_home.has_key']);
    });

    it('keeps the door locked without the key, opens it with the key, which is used up, then makes it the way out', () => {
        const door = itemCalled('debug_home.locked_door');

        const locked = findSceneState(door, {});
        expect(locked).not.toBeNull();
        expect(locked?.sets).toBeUndefined();

        const opening = findSceneState(door, { 'debug_home.has_key': true });
        expect(opening?.sets).toEqual(['debug_home.unlocked']);
        expect(opening?.clears).toEqual(['debug_home.has_key']);

        const open = findSceneState(door, { 'debug_home.unlocked': true });
        expect(open?.action).toBe('exit');
        expect(open?.line).toBeUndefined();
        expect(open?.sets).toBeUndefined();
        expect(open?.clears).toBeUndefined();
    });

    it('has the resident say something different before the key, with it, and once the door is open, changing nothing', () => {
        const resident = itemCalled('debug_home.resident');
        const said = [
            findSceneState(resident, {}),
            findSceneState(resident, { 'debug_home.has_key': true }),
            findSceneState(resident, { 'debug_home.unlocked': true }),
        ];

        expect(said).not.toContain(null);
        expect(new Set(said).size).toBe(3);
        said.forEach((state) => {
            expect(state?.sets).toBeUndefined();
            expect(state?.clears).toBeUndefined();
        });
    });
});

describe('fillDrawOrder', () => {
    const standingAt = (id: string, z: number) => ({
        id, box: { center: { x: 1200, y: 10, z }, half: { x: 10, y: 10, z: 10 } }, states: [],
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
            { id: 'blocked_at.post', box: { center: post, half }, states: [] },
            {
                id: 'blocked_at.hidden',
                box: { center: { x: 1200, y: 10, z: 100 }, half },
                shownWhen: { requires: ['debug_home.has_key'] },
                states: [],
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
    const box = (id: string, x: number) => ({ id, box: { center: { x, y: 10, z: 100 }, half }, states: [] });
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

// Lines are compared with the room's data, never spelled out: they're placeholders
describe('Interacting - scenario (stub platform)', () => {
    const itemCalled = (id: string): SceneInteractable => INVESTIGATION_ROOM.interactables.find((item) => item.id === id)!;
    const key = itemCalled('debug_home.key');
    const door = itemCalled('debug_home.locked_door');
    const resident = itemCalled('debug_home.resident');
    let scenario: Scenario;

    beforeEach(() => {
        scenario = createScenario({ debugSettings: createDebugSettings() });
        scenario.enterScene();
        scenario.tick(120);
    });

    // Up against its left side, facing it
    const standBeside = ({ box: { center, half } }: SceneInteractable): void => {
        const { discrete, interpolated } = scenario.gameState;
        interpolated.scenePosition.x = wrapX(center.x - half.x - SCENE_PLAYER_HALF.x, ring);
        interpolated.scenePosition.z = center.z;
        discrete.sceneFacing = 1;
        scenario.tick();
    };

    // Interacts, reads what was said, and closes the bubble
    const talkTo = (item: SceneInteractable): string | undefined => {
        standBeside(item);
        scenario.press({ interact: true });
        const line = scenario.gameState.discrete.activeSpeech?.line;
        scenario.press({ interact: true });
        return line;
    };

    it('picks up the key: the flag is set and the key is gone, with its bubble where it was', () => {
        const { discrete } = scenario.gameState;
        standBeside(key);

        scenario.press({ interact: true });

        expect(discrete.activeSpeech).toEqual({ speakerId: key.id, line: key.states[0].line, choice: null });
        expect(hasFlag(discrete.flags, 'debug_home.has_key')).toBe(true);
        expect(isShown(key, discrete.flags)).toBe(false);
        // Drawn, not only set: a hidden item still has a place for its bubble, just right of the middle
        expect(scenario.speech.lastView?.text).toBe(key.states[0].line);
        expect(scenario.speech.lastView?.x).toBeCloseTo((SCENE_WIDTH_PX / 2 + key.box.half.x + SCENE_PLAYER_HALF.x) / SCENE_WIDTH_PX);
    });

    it('does nothing on Interact with nothing in reach', () => {
        const { discrete } = scenario.gameState;
        expect(discrete.interactTarget).toBeNull();

        scenario.press({ interact: true });

        expect(discrete.activeSpeech).toBeNull();
        expect(discrete.flags).toEqual({});
    });

    it('solves the puzzle: a locked door, the key, the door opens and uses it up, then lets you out', () => {
        const { discrete } = scenario.gameState;
        const { flags } = discrete;
        const [, opening, locked] = door.states;

        expect(talkTo(door)).toBe(locked.line);
        expect(flags).toEqual({});

        talkTo(key);
        expect(flags).toEqual({ 'debug_home.has_key': true });

        expect(talkTo(door)).toBe(opening.line);
        expect(flags).toEqual({ 'debug_home.unlocked': true });

        standBeside(door);
        scenario.press({ interact: true });
        expect(discrete.gameMode).toBe('world_3d');
        expect(flags).toEqual({ 'debug_home.unlocked': true });
    });

    it('leaves through the open door, with no bubble and no target left behind', () => {
        const { discrete } = scenario.gameState;
        setFlag(discrete.flags, 'debug_home.unlocked');
        standBeside(door);
        expect(discrete.interactTarget).toBe(door.id);

        scenario.press({ interact: true });

        expect(discrete.gameMode).toBe('world_3d');
        expect(discrete.sceneId).toBeNull();
        expect(discrete.activeSpeech).toBeNull();
        // Checked on the leaving tick: the world picks its own target on the next one, which would hide a leftover
        expect(discrete.interactTarget).toBeNull();
    });

    it('takes a press of its own to leave: not the one that opens the door, nor the one that closes its bubble', () => {
        const { discrete } = scenario.gameState;
        setFlag(discrete.flags, 'debug_home.has_key');
        standBeside(door);

        scenario.press({ interact: true });
        expect(hasFlag(discrete.flags, 'debug_home.unlocked')).toBe(true);
        expect(discrete.activeSpeech).not.toBeNull();
        expect(discrete.gameMode).toBe('scene_2d');

        scenario.press({ interact: true });
        scenario.tick(5);
        expect(discrete.activeSpeech).toBeNull();
        expect(discrete.gameMode).toBe('scene_2d');

        scenario.press({ interact: true });
        expect(discrete.gameMode).toBe('world_3d');
    });

    it('has the resident say something new as the puzzle goes on', () => {
        const [afterDoor, withKey, hello] = resident.states;

        expect(talkTo(resident)).toBe(hello.line);
        talkTo(key);
        expect(talkTo(resident)).toBe(withKey.line);
        talkTo(door);
        expect(talkTo(resident)).toBe(afterDoor.line);
    });

    it('holds you still while the bubble is open', () => {
        const { discrete, interpolated } = scenario.gameState;
        standBeside(resident);
        scenario.press({ interact: true });
        expect(discrete.activeSpeech).not.toBeNull();
        const before = { ...interpolated.scenePosition };

        scenario.input.setIntent({ move: { x: -1, y: -1 } });
        scenario.tick(10);

        expect(interpolated.scenePosition).toEqual(before);
    });

    it('closes on Interact without opening again', () => {
        const { discrete } = scenario.gameState;
        standBeside(resident);
        scenario.press({ interact: true });
        expect(discrete.activeSpeech).not.toBeNull();

        scenario.press({ interact: true });
        // A few more, so a press left over from closing would show
        scenario.tick(5);

        expect(discrete.activeSpeech).toBeNull();
    });

    it('closes on Back without leaving the scene', () => {
        const { discrete } = scenario.gameState;
        standBeside(resident);
        scenario.press({ interact: true });
        expect(discrete.activeSpeech).not.toBeNull();

        scenario.press({ back: true });
        scenario.tick(5);

        expect(discrete.activeSpeech).toBeNull();
        expect(discrete.gameMode).toBe('scene_2d');
    });
});
