import { describe, it, expect } from 'vitest';
import { firstBlockLeft, layerRing } from './parallax';
import { SCENE_WIDTH_PX, type BackdropBlock } from './scene';
import { dx } from './lane';

const RING = 2400;
const MIDDLE = SCENE_WIDTH_PX / 2;

const blockAt = (x: number, width = 60): BackdropBlock => ({ x, width, height: 100 });

// Every copy's left edge, as the drawing walks them
const leftsOf = (block: BackdropBlock, scroll: number, cameraX: number): number[] => {
    const lefts: number[] = [];
    for (let left = firstBlockLeft(block, scroll, cameraX, RING); left < SCENE_WIDTH_PX; left += layerRing(RING, scroll)) {
        lefts.push(left);
    }
    return lefts;
};

describe('parallax', () => {
    it('gives a layer a ring as much shorter as it scrolls slower', () => {
        expect(layerRing(RING, 0.25)).toBe(600);
        expect(layerRing(RING, 1)).toBe(RING);
    });

    it('puts a block\'s left edge mid-screen when the camera reaches it', () => {
        expect(leftsOf(blockAt(300), 0.5, 600)).toEqual([MIDDLE]);
    });

    it('slides a block the other way as you walk, at its layer\'s share of the distance', () => {
        const [before] = leftsOf(blockAt(300), 0.5, 600);
        const [after] = leftsOf(blockAt(300), 0.5, 640);

        expect(after - before).toBeCloseTo(-20, 6);
    });

    it('keeps pace with the floor at a scroll of 1', () => {
        const [left] = leftsOf(blockAt(100), 1, 2350);

        expect(left).toBeCloseTo(MIDDLE + dx(100, 2350, RING), 6);
    });

    it('repeats a block across the screen when its ring is shorter than the screen', () => {
        // A ring of 600 on a screen of 800
        expect(leftsOf(blockAt(0), 0.25, 1600)).toEqual([0, 600]);
    });

    it('still has a block that\'s partly off the left edge', () => {
        // Its left edge is 30 past the screen's, half its width
        expect(leftsOf(blockAt(0), 1, MIDDLE + 30)[0]).toBeCloseTo(-30, 6);
    });

    it.each([0.25, 0.5, 0.3])('doesn\'t jump at the seam, either way, at a scroll of %s', (scroll) => {
        const step = 0.5;
        // All on screen at the seam
        [0, 137, 300].forEach((x) => {
            const before = leftsOf(blockAt(x), scroll, RING - step);
            const after = leftsOf(blockAt(x), scroll, step);

            // One unit walked, the seam in the middle of it. Clear of the edges, so no copy has just come or gone.
            const inView = (left: number): boolean => left > 10 && left < SCENE_WIDTH_PX - 10;
            const moved = after.filter(inView);
            const expected = before.filter(inView).map((left) => left - scroll);
            expect(moved.length).toBeGreaterThan(0);
            expect(moved).toHaveLength(expected.length);
            moved.forEach((left, i) => expect(left).toBeCloseTo(expected[i], 6));
        });
    });
});
