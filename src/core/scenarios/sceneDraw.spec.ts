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
    INVESTIGATION_ROOM, SCENE_BEZEL_COLOR, SCENE_GAME_AREA_COLOR, SCENE_WIDTH_PX, SCENE_HEIGHT_PX, SCENE_SPRITE_SIZE,
} from '../scene';
import { SCENE_BACK_Y, SCENE_MARKER_WIDTH } from '../lighting/renderSystem';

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
            .flatMap((draw) => (draw.kind === 'fillRect' && draw.height === INVESTIGATION_ROOM.depth ? [draw.x + draw.width / 2] : []))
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
                if (draw.kind !== 'fillRect' || draw.height !== INVESTIGATION_ROOM.depth) return;
                expect(draw.y).toBe(SCENE_BACK_Y);
                expect(draw.width).toBe(SCENE_MARKER_WIDTH);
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
            vi.spyOn(scenario.renderer, 'fillRect').mockImplementation((_x, _y, _w, height) => {
                order.push(height === INVESTIGATION_ROOM.depth ? 'line' : 'fill');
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

    it('never clips outside the scene', () => {
        const draws = recordDraws(scenario);

        scenario.tick();

        // The world drew, so the frame ran and the check below means something
        expect(draws.some((draw) => draw.kind === 'mesh')).toBe(true);
        expect(draws.some((draw) => draw.kind === 'clip')).toBe(false);
    });
});
