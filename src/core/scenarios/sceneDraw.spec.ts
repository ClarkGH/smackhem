import {
    describe,
    it,
    expect,
    beforeEach,
    vi,
} from 'vitest';
import type { Vec3 } from '../../types/common';
import { createScenario, type Scenario } from '../../testing/scenario';
import { createDebugSettings } from '../settings/debugSettings';
import { projectPointInto } from '../math/mathHelpers';
import {
    INVESTIGATION_ROOM, SCENES, SCENE_BEZEL_COLOR, SCENE_GAME_AREA_COLOR, SCENE_WIDTH_PX, SCENE_HEIGHT_PX, SCENE_SPRITE_SIZE,
    type Scene,
} from '../scene';
import type { SceneId } from '../gameState';
import {
    SCENE_BACK_Y, SCENE_MARKER_WIDTH, SCENE_PLACEHOLDER_COLOR, SCENE_PROMPT_OFFSET, SCENE_SHADOW_COLOR, sceneBoxTop,
} from '../lighting/renderSystem';
import { setFlag } from '../flags';

type Draw =
    | { kind: 'clear'; r: number; g: number; b: number; a: number }
    | { kind: 'fillRect'; x: number; y: number; width: number; height: number; color: Vec3; viewProj: Float32Array }
    | { kind: 'clip'; x: number; y: number; width: number; height: number; viewProj: Float32Array }
    | { kind: 'mesh' };

/**
 * Records clears, fills and meshes from now on, in call order.
 * Copied at call time: RenderSystem reuses its matrices and colors (M-1).
 */
const recordDraws = (scenario: Scenario): Draw[] => {
    const draws: Draw[] = [];
    const { renderer } = scenario;
    vi.spyOn(renderer, 'clear').mockImplementation((r, g, b, a) => {
        draws.push({
            kind: 'clear', r, g, b, a,
        });
    });
    vi.spyOn(renderer, 'fillRect').mockImplementation((x, y, width, height, color) => {
        draws.push({
            kind: 'fillRect', x, y, width, height, color: { ...color }, viewProj: renderer.getViewProjection().slice(),
        });
    });
    vi.spyOn(renderer, 'clipToRect').mockImplementation((x, y, width, height) => {
        draws.push({
            kind: 'clip', x, y, width, height, viewProj: renderer.getViewProjection().slice(),
        });
    });
    vi.spyOn(renderer, 'drawMesh').mockImplementation(() => {
        draws.push({ kind: 'mesh' });
    });
    return draws;
};

// Where a logical point lands in NDC (-1..1, y up). projectPointInto has its own spec in mathHelpers.spec.ts
const toNdc = (m: Float32Array, x: number, y: number): { x: number; y: number } => {
    const out = { x: 0, y: 0 };
    projectPointInto({ elements: m }, x, y, 0, out);
    return out;
};

// Width too, or a backdrop block as tall as the lane is deep would count as one
const isLine = (width: number, height: number): boolean => width === SCENE_MARKER_WIDTH && height === INVESTIGATION_ROOM.depth;

describe('sceneBoxTop', () => {
    const { ring } = INVESTIGATION_ROOM;
    const half = { x: 12, y: 12, z: 12 };

    it('is the middle of the box\'s top edge, its bottom edge at its front face', () => {
        const out = { x: 0, y: 0 };

        // The room's key, seen from the spawn
        sceneBoxTop({ center: { x: 1500, y: 12, z: 100 }, half }, 1200, ring, out);

        expect(out).toEqual({ x: 700, y: 448 });
    });

    it('goes through dx, the short way across the ring\'s seam', () => {
        const out = { x: 0, y: 0 };

        sceneBoxTop({ center: { x: 30, y: 12, z: 100 }, half }, ring - 20, ring, out);

        expect(out).toEqual({ x: SCENE_WIDTH_PX / 2 + 50, y: 448 });
    });
});

describe('Drawing the scene - scenario (stub platform)', () => {
    let scenario: Scenario;

    beforeEach(() => {
        scenario = createScenario({ debugSettings: createDebugSettings() });
        // Something solid in the world, so a frame that draws the world is easy to spot
        scenario.addChunk({
            meshes: [{
                type: 'cube', pos: [0, 0, -3], scale: 1, color: [1, 1, 1],
            }],
        });
    });

    it('paints the bezel over the whole canvas, then the game area over it', () => {
        scenario.enterScene();
        const draws = recordDraws(scenario);

        scenario.tick();

        // The first two: the floor lines are fills too, and come after (below)
        expect(draws.filter((draw) => draw.kind === 'clear' || draw.kind === 'fillRect').slice(0, 2).map((draw) => {
            if (draw.kind !== 'fillRect') return draw;
            const {
                kind, x, y, width, height, color,
            } = draw;
            return {
                kind, x, y, width, height, color,
            };
        })).toEqual([
            {
                kind: 'clear', r: SCENE_BEZEL_COLOR.x, g: SCENE_BEZEL_COLOR.y, b: SCENE_BEZEL_COLOR.z, a: 1,
            },
            {
                kind: 'fillRect', x: 0, y: 0, width: SCENE_WIDTH_PX, height: SCENE_HEIGHT_PX, color: SCENE_GAME_AREA_COLOR,
            },
        ]);
    });

    it('can tell the bezel from the game area', () => {
        // Otherwise the test above can't catch the two being swapped
        expect(SCENE_BEZEL_COLOR).not.toEqual(SCENE_GAME_AREA_COLOR);
    });

    it('fills in the game area\'s logical units: (0, 0) is its top-left, (800, 600) its bottom-right', () => {
        scenario.enterScene();
        const draws = recordDraws(scenario);

        scenario.tick();

        const fill = draws.find((draw) => draw.kind === 'fillRect');
        if (fill?.kind !== 'fillRect') throw new Error('No fill this frame');
        // The stub's viewport is 800 x 600, so the game area fits it exactly
        const topLeft = toNdc(fill.viewProj, 0, 0);
        const bottomRight = toNdc(fill.viewProj, SCENE_WIDTH_PX, SCENE_HEIGHT_PX);
        expect(topLeft.x).toBeCloseTo(-1, 6);
        expect(topLeft.y).toBeCloseTo(1, 6);
        expect(bottomRight.x).toBeCloseTo(1, 6);
        expect(bottomRight.y).toBeCloseTo(-1, 6);
    });

    it('draws at full strength while the entry transition still runs: no fade', () => {
        scenario.enterScene();
        const draws = recordDraws(scenario);

        scenario.tick();

        // The timer is kept for the iris wipe, so it's still running here
        expect(scenario.gameState.discrete.sceneIsTransitioning).toBe(true);
        expect(scenario.gameState.interpolated.sceneTransitionProgress).toBeLessThan(1);
        const clear = draws.find((draw) => draw.kind === 'clear');
        expect(clear).toEqual({
            kind: 'clear', r: SCENE_BEZEL_COLOR.x, g: SCENE_BEZEL_COLOR.y, b: SCENE_BEZEL_COLOR.z, a: 1,
        });
    });

    it('draws none of the world underneath', () => {
        const worldDraws = recordDraws(scenario);
        scenario.tick();
        // The cube is drawn while in the world, so the check below means something
        expect(worldDraws.some((draw) => draw.kind === 'mesh')).toBe(true);
        vi.restoreAllMocks();

        scenario.enterScene();
        const sceneDraws = recordDraws(scenario);
        scenario.tick();

        expect(sceneDraws.some((draw) => draw.kind === 'mesh')).toBe(false);
    });

    it('neither clears nor fills outside the scene', () => {
        const draws = recordDraws(scenario);

        scenario.tick();

        expect(draws.some((draw) => draw.kind === 'clear' || draw.kind === 'fillRect')).toBe(false);
    });

    it('clips to the game area once, after the bezel clear and the game-area fill, under the fill\'s projection', () => {
        scenario.enterScene();
        const draws = recordDraws(scenario);

        scenario.tick();

        const kinds = draws.filter((draw) => draw.kind !== 'mesh').map((draw) => draw.kind);
        expect(kinds.slice(0, 3)).toEqual(['clear', 'fillRect', 'clip']);
        expect(kinds.filter((kind) => kind === 'clip')).toHaveLength(1);
        const fill = draws.find((draw) => draw.kind === 'fillRect');
        const clip = draws.find((draw) => draw.kind === 'clip');
        if (fill?.kind !== 'fillRect' || clip?.kind !== 'clip') throw new Error('No fill or no clip this frame');
        expect({
            x: clip.x, y: clip.y, width: clip.width, height: clip.height,
        }).toEqual({
            x: 0, y: 0, width: SCENE_WIDTH_PX, height: SCENE_HEIGHT_PX,
        });
        expect(clip.viewProj).toEqual(fill.viewProj);
    });

    it('draws you in the middle across, wherever you are on the ring, and at BACK_Y + z down, feet first', async () => {
        // The sprite's texture loads asynchronously
        await new Promise((resolve) => { setTimeout(resolve, 0); });
        scenario.enterScene();
        const sprites: { mvp: Float32Array; viewProj: Float32Array }[] = [];
        vi.spyOn(scenario.renderer, 'drawScreenQuad').mockImplementation((_texture, transform) => {
            sprites.push({ mvp: transform.elements.slice(), viewProj: scenario.renderer.getViewProjection().slice() });
        });
        const position = scenario.gameState.interpolated.scenePosition;

        // Two very different spots, so a sprite that follows x would show
        [{ x: 300, z: 50 }, { x: 2100, z: 180 }].forEach(({ x, z }) => {
            position.x = x;
            position.z = z;
            sprites.length = 0;
            scenario.tick();

            expect(sprites).toHaveLength(1);
            const { mvp, viewProj } = sprites[0];
            // The quad's own middle, and where the middle should be: half a sprite above the feet
            const drawn = toNdc(mvp, 0, 0);
            const expected = toNdc(viewProj, SCENE_WIDTH_PX / 2, SCENE_BACK_Y + z - SCENE_SPRITE_SIZE / 2);
            expect(drawn.x).toBeCloseTo(expected.x, 6);
            expect(drawn.y).toBeCloseTo(expected.y, 6);
        });
    });

    describe('the floor lines', () => {
        // Where each floor line's middle is on screen, left to right. A line spans the lane's whole depth.
        const lineCenters = (draws: Draw[]): number[] => draws
            .flatMap((draw) => (draw.kind === 'fillRect' && isLine(draw.width, draw.height) ? [draw.x + draw.width / 2] : []))
            .sort((a, b) => a - b);

        const frameAt = (x: number): Draw[] => {
            scenario.enterScene();
            scenario.gameState.interpolated.scenePosition.x = x;
            const draws = recordDraws(scenario);
            scenario.tick();
            return draws;
        };

        it('draws one every SCENE_MARKER_SPACING across the game area, from the back of the lane to the front', () => {
            const draws = frameAt(INVESTIGATION_ROOM.spawn.position.x);

            // The spawn sits on a line, so one is under you and the end ones are half off screen
            expect(lineCenters(draws)).toEqual([0, 100, 200, 300, 400, 500, 600, 700, 800]);
            draws.forEach((draw) => {
                if (draw.kind !== 'fillRect' || !isLine(draw.width, draw.height)) return;
                expect(draw.y).toBe(SCENE_BACK_Y);
            });
        });

        it('scrolls them the other way by exactly what you walked', () => {
            const centers = lineCenters(frameAt(INVESTIGATION_ROOM.spawn.position.x + 30));

            expect(centers).toEqual([70, 170, 270, 370, 470, 570, 670, 770]);
        });

        it('keeps them evenly spaced across the ring\'s seam, with no gap or doubled line', () => {
            const centers = lineCenters(frameAt(20));

            expect(centers).toEqual([80, 180, 280, 380, 480, 580, 680, 780]);
        });

        it('marks the lane\'s back and front edges across the whole game area', () => {
            const edges = frameAt(INVESTIGATION_ROOM.spawn.position.x).flatMap((draw) => (
                draw.kind === 'fillRect' && draw.width === SCENE_WIDTH_PX && draw.height === SCENE_MARKER_WIDTH
                    ? [{ x: draw.x, middle: draw.y + draw.height / 2 }] : []));

            expect(edges).toEqual([
                { x: 0, middle: SCENE_BACK_Y },
                { x: 0, middle: SCENE_BACK_Y + INVESTIGATION_ROOM.depth },
            ]);
        });

        it('draws them after the clip and before you, so you stand on them and they stay in the game area', async () => {
            await new Promise((resolve) => { setTimeout(resolve, 0); });
            const order: string[] = [];
            const draws = frameAt(INVESTIGATION_ROOM.spawn.position.x);
            vi.spyOn(scenario.renderer, 'drawScreenQuad').mockImplementation(() => { order.push('you'); });
            vi.spyOn(scenario.renderer, 'fillRect').mockImplementation((_x, _y, width, height) => {
                order.push(isLine(width, height) ? 'line' : 'fill');
            });
            vi.spyOn(scenario.renderer, 'clipToRect').mockImplementation(() => { order.push('clip'); });
            expect(lineCenters(draws).length).toBeGreaterThan(0);

            scenario.tick();

            const clipAt = order.indexOf('clip');
            const youAt = order.indexOf('you');
            expect(youAt).toBeGreaterThan(-1);
            expect(order.indexOf('line')).toBeGreaterThan(clipAt);
            expect(order.lastIndexOf('line')).toBeLessThan(youAt);
        });
    });

    describe('the backdrop', () => {
        // A test backdrop, so moving the room's own blocks around never breaks these
        const FAR = { x: 0.31, y: 0.31, z: 0.31 };
        const NEAR = { x: 0.32, y: 0.32, z: 0.32 };
        const rooms = SCENES as Record<SceneId, Scene>;

        beforeEach(() => {
            rooms['debug_home.investigation_room'] = {
                ...INVESTIGATION_ROOM,
                backdrop: [
                    { scroll: 0.25, color: FAR, blocks: [{ x: 0, width: 60, height: 100 }] },
                    { scroll: 0.5, color: NEAR, blocks: [{ x: 300, width: 40, height: 50 }] },
                ],
            };
            return () => { rooms['debug_home.investigation_room'] = INVESTIGATION_ROOM; };
        });

        const frameAt = (x: number): Draw[] => {
            scenario.gameState.interpolated.scenePosition.x = x;
            const draws = recordDraws(scenario);
            scenario.tick();
            return draws;
        };

        const blocksIn = (draws: Draw[], color: Vec3) => draws.flatMap((draw) => (
            draw.kind === 'fillRect' && draw.color.x === color.x
                ? [{
                    x: draw.x, y: draw.y, width: draw.width, height: draw.height,
                }] : []));

        it('stands each layer\'s blocks on the lane\'s back edge', () => {
            scenario.enterScene();

            const draws = frameAt(600);

            expect(blocksIn(draws, FAR)).toEqual([{
                x: 250, y: SCENE_BACK_Y - 100, width: 60, height: 100,
            }]);
            expect(blocksIn(draws, NEAR)).toEqual([{
                x: 400, y: SCENE_BACK_Y - 50, width: 40, height: 50,
            }]);
        });

        it('draws every copy on screen when a layer\'s ring is shorter than the screen', () => {
            scenario.enterScene();

            expect(blocksIn(frameAt(1600), FAR).map(({ x }) => x)).toEqual([0, 600]);
        });

        it('draws far to near, then the floor, then its lines, all after the clip', () => {
            scenario.enterScene();

            const order = frameAt(600).flatMap((draw) => {
                if (draw.kind === 'clip') return ['clip'];
                if (draw.kind !== 'fillRect') return [];
                if (draw.color.x === FAR.x) return ['far'];
                if (draw.color.x === NEAR.x) return ['near'];
                if (isLine(draw.width, draw.height)) return ['line'];
                return draw.y === SCENE_BACK_Y && draw.width === SCENE_WIDTH_PX ? ['floor'] : [];
            });

            expect(order.slice(0, 5)).toEqual(['clip', 'far', 'near', 'floor', 'line']);
            expect(order.filter((what) => what === 'floor')).toHaveLength(1);
        });

        it('holds still under Reduced Motion, while the floor still scrolls', () => {
            const lines = (draws: Draw[]): number[] => draws.flatMap((draw) => (
                draw.kind === 'fillRect' && isLine(draw.width, draw.height) ? [draw.x] : []));
            scenario.enterScene();
            scenario.settings.reducedMotion = true;
            const before = frameAt(600);
            vi.restoreAllMocks();

            const after = frameAt(640);

            expect(blocksIn(before, FAR)).not.toEqual([]);
            expect(blocksIn(after, FAR)).toEqual(blocksIn(before, FAR));
            expect(blocksIn(after, NEAR)).toEqual(blocksIn(before, NEAR));
            expect(lines(after)).not.toEqual(lines(before));
        });
    });

    describe('the shadows', () => {
        // What one frame draws, in order, a run of the same thing counted once
        const orderNow = (): string[] => {
            const order: string[] = [];
            const note = (what: string): void => { if (order[order.length - 1] !== what) order.push(what); };
            vi.spyOn(scenario.renderer, 'drawScreenQuad').mockImplementation(() => note('you'));
            vi.spyOn(scenario.renderer, 'fillRect').mockImplementation((_x, _y, width, height, color) => {
                if (color.x === SCENE_SHADOW_COLOR.x) note('shadow');
                else if (isLine(width, height)) note('line');
                else if (color.x === SCENE_PLACEHOLDER_COLOR.x) note('box');
            });
            scenario.tick();
            return order;
        };

        // Strips whose top is at the feet: one per shadow
        const shadowsAt = (footY: number): { x: number; width: number }[] => {
            const draws = recordDraws(scenario);
            scenario.tick();
            return draws.flatMap((draw) => (
                draw.kind === 'fillRect' && draw.color.x === SCENE_SHADOW_COLOR.x && Math.abs(draw.y - footY) < 1e-6
                    ? [{ x: draw.x, width: draw.width }] : []));
        };

        beforeEach(async () => {
            await new Promise((resolve) => { setTimeout(resolve, 0); });
            scenario.enterScene();
        });

        it('are drawn over the floor lines and under everything standing', () => {
            const order = orderNow();

            expect(order.filter((what) => what === 'shadow')).toHaveLength(1);
            expect(order.indexOf('shadow')).toBeGreaterThan(order.lastIndexOf('line'));
            expect(order.indexOf('shadow')).toBeLessThan(order.indexOf('box'));
            expect(order.indexOf('shadow')).toBeLessThan(order.indexOf('you'));
        });

        it('start at your feet, wherever you stand', () => {
            scenario.gameState.interpolated.scenePosition.z = 150;

            const [shadow, ...rest] = shadowsAt(SCENE_BACK_Y + 150);

            expect(rest).toEqual([]);
            expect(shadow.x).toBeLessThan(SCENE_WIDTH_PX / 2 + SCENE_SPRITE_SIZE / 2);
            expect(shadow.x + shadow.width).toBeGreaterThan(SCENE_WIDTH_PX / 2 - SCENE_SPRITE_SIZE / 2);
        });

        it('start at the key\'s front face, and go when you pick it up', () => {
            // The key's bottom edge on screen, from its own drawing test
            expect(shadowsAt(472)).toHaveLength(1);
            vi.restoreAllMocks();

            setFlag(scenario.gameState.discrete.flags, 'debug_home.has_key');

            expect(shadowsAt(472)).toHaveLength(0);
        });
    });

    describe('the room\'s interactables', () => {
        // Placeholder boxes, told apart by size: x and y are the top-left, in the game area's units.
        // The bottom edge sits at the box's front face (center.z + half.z), where collision stops you.
        const DOOR = {
            x: 76, y: 304, width: 48, height: 96,
        };
        const KEY = {
            x: 688, y: 448, width: 24, height: 24,
        };
        const isRect = (
            draw: { x: number; y: number; width: number; height: number },
            rect: typeof DOOR,
        ): boolean => draw.x === rect.x && draw.y === rect.y && draw.width === rect.width && draw.height === rect.height;

        // What one frame draws, in order: 'door', 'key', 'line', 'you' or 'fill'
        const orderAt = async (z: number): Promise<string[]> => {
            await new Promise((resolve) => { setTimeout(resolve, 0); });
            scenario.enterScene();
            scenario.gameState.interpolated.scenePosition.z = z;
            const order: string[] = [];
            vi.spyOn(scenario.renderer, 'drawScreenQuad').mockImplementation(() => { order.push('you'); });
            vi.spyOn(scenario.renderer, 'fillRect').mockImplementation((x, y, width, height) => {
                const rect = {
                    x, y, width, height,
                };
                if (isRect(rect, DOOR)) order.push('door');
                else if (isRect(rect, KEY)) order.push('key');
                else order.push(isLine(width, height) ? 'line' : 'fill');
            });
            scenario.tick();
            return order;
        };

        it('draws the door and the key where they stand, seen from the spawn', () => {
            scenario.enterScene();
            const draws = recordDraws(scenario);

            scenario.tick();

            const rects = draws.flatMap((draw) => (draw.kind === 'fillRect' ? [draw] : []));
            expect(rects.filter((draw) => isRect(draw, DOOR))).toHaveLength(1);
            expect(rects.filter((draw) => isRect(draw, KEY))).toHaveLength(1);
        });

        it('stops drawing the key once you have it, and keeps drawing the door', () => {
            scenario.enterScene();
            setFlag(scenario.gameState.discrete.flags, 'debug_home.has_key');
            const draws = recordDraws(scenario);

            scenario.tick();

            const rects = draws.flatMap((draw) => (draw.kind === 'fillRect' ? [draw] : []));
            expect(rects.some((draw) => isRect(draw, KEY))).toBe(false);
            expect(rects.filter((draw) => isRect(draw, DOOR))).toHaveLength(1);
        });

        it('draws them over the floor lines', async () => {
            const order = await orderAt(INVESTIGATION_ROOM.spawn.position.z);

            expect(order.indexOf('door')).toBeGreaterThan(order.lastIndexOf('line'));
            expect(order.indexOf('key')).toBeGreaterThan(order.lastIndexOf('line'));
        });

        it('draws the door, at the back, before you', async () => {
            const order = await orderAt(INVESTIGATION_ROOM.spawn.position.z);

            expect(order.indexOf('door')).toBeGreaterThan(-1);
            expect(order.indexOf('door')).toBeLessThan(order.indexOf('you'));
        });

        it('draws the key behind you when you stand in front of it, and over you when you stand behind it', async () => {
            const inFront = await orderAt(150);
            expect(inFront.indexOf('key')).toBeGreaterThan(-1);
            expect(inFront.indexOf('key')).toBeLessThan(inFront.indexOf('you'));
            vi.restoreAllMocks();

            const behind = await orderAt(50);
            expect(behind.indexOf('key')).toBeGreaterThan(behind.indexOf('you'));
        });

        // The room's own boxes are far from the seam, so this swaps in a test room with one just past it
        it('places a box through dx, so one just across the ring\'s seam is drawn beside you', () => {
            const rooms = SCENES as Record<SceneId, Scene>;
            const room = rooms['debug_home.investigation_room'];
            rooms['debug_home.investigation_room'] = {
                ...room,
                interactables: [{
                    id: 'seam_test.box', box: { center: { x: 30, y: 12, z: 100 }, half: { x: 12, y: 12, z: 12 } }, states: [],
                }],
            };
            try {
                scenario.enterScene();
                // 50 units before the box, the short way round
                scenario.gameState.interpolated.scenePosition.x = room.ring - 20;
                const draws = recordDraws(scenario);

                scenario.tick();

                const rects = draws.flatMap((draw) => (draw.kind === 'fillRect' && draw.width === 24 && draw.height === 24 ? [draw] : []));
                expect(rects.map(({ x, y }) => ({ x, y }))).toEqual([{ x: SCENE_WIDTH_PX / 2 + 50 - 12, y: 448 }]);
            } finally {
                rooms['debug_home.investigation_room'] = room;
            }
        });
    });

    describe('the interact prompt', () => {
        // Up against the key's left side, facing it: the key is 28 units to your right
        const faceTheKey = (): void => {
            scenario.enterScene();
            const position = scenario.gameState.interpolated.scenePosition;
            position.x = 1472;
            position.z = 100;
            scenario.gameState.discrete.sceneFacing = 1;
            scenario.tick();
        };
        // The key's top middle, raised by the offset, in the game area's units
        const overKey = { x: SCENE_WIDTH_PX / 2 + 28, y: 448 - SCENE_PROMPT_OFFSET };

        it('sits over the box you\'d interact with', () => {
            faceTheKey();

            const view = scenario.prompt.lastView;
            expect(view).not.toBeNull();
            expect(view!.x).toBeCloseTo(overKey.x / SCENE_WIDTH_PX, 6);
            expect(view!.y).toBeCloseTo(overKey.y / SCENE_HEIGHT_PX, 6);
        });

        it('stays over the box on a wider screen, with bezel either side', () => {
            vi.spyOn(scenario.renderer, 'getViewportWidth').mockReturnValue(1200);
            faceTheKey();

            // 1200 x 600 shows the game area at full height with 200 units of bezel on each side
            const view = scenario.prompt.lastView;
            expect(view).not.toBeNull();
            expect(view!.x).toBeCloseTo((overKey.x + 200) / 1200, 6);
            expect(view!.y).toBeCloseTo(overKey.y / SCENE_HEIGHT_PX, 6);
        });

        it('shows nothing when there\'s nothing to interact with', () => {
            faceTheKey();
            // Shown first, so hiding it means something
            expect(scenario.prompt.lastView).not.toBeNull();

            scenario.gameState.discrete.sceneFacing = -1;
            scenario.tick();

            expect(scenario.prompt.lastView).toBeNull();
        });

        it('goes away when you leave the scene', () => {
            faceTheKey();
            expect(scenario.prompt.lastView).not.toBeNull();

            scenario.leaveScene();
            scenario.tick();

            expect(scenario.gameState.discrete.gameMode).toBe('world_3d');
            expect(scenario.prompt.lastView).toBeNull();
        });
    });

    it('never clips outside the scene', () => {
        const draws = recordDraws(scenario);

        scenario.tick();

        // The world drew, so the frame ran and the check below means something
        expect(draws.some((draw) => draw.kind === 'mesh')).toBe(true);
        expect(draws.some((draw) => draw.kind === 'clip')).toBe(false);
    });
});
