import { describe, it, expect } from 'vitest';
import {
    SHADOW_MAX_LENGTH, SHADOW_STRIPS, shadowStrip, type ShadowBody,
} from './sceneShadow';
import type { SceneLight } from './scene';

const BOX: ShadowBody = {
    x: 400, footY: 500, halfWidth: 12, height: 20, round: false,
};
const LIGHT: SceneLight = { lean: 0.5, length: 1 };

const stripsOf = (body: ShadowBody, light: SceneLight) => Array.from({ length: SHADOW_STRIPS }, (_, i) => {
    const out = {
        x: 0, y: 0, width: 0, height: 0,
    };
    shadowStrip(i, body, light, out);
    return out;
});

const lengthOf = (body: ShadowBody, light: SceneLight): number => stripsOf(body, light).reduce((sum, { height }) => sum + height, 0);
const middles = (body: ShadowBody, light: SceneLight): number[] => stripsOf(body, light).map(({ x, width }) => x + width / 2);

describe('shadowStrip', () => {
    it('starts at the feet and runs toward the front with no gaps', () => {
        const strips = stripsOf(BOX, LIGHT);

        expect(strips[0].y).toBe(500);
        for (let i = 1; i < strips.length; i += 1) {
            expect(strips[i].y).toBeCloseTo(strips[i - 1].y + strips[i - 1].height, 6);
        }
    });

    it('is longer for a taller body, up to a limit', () => {
        expect(lengthOf(BOX, LIGHT)).toBeCloseTo(20, 6);
        expect(lengthOf({ ...BOX, height: 40 }, LIGHT)).toBeCloseTo(40, 6);
        expect(lengthOf({ ...BOX, height: 500 }, LIGHT)).toBeCloseTo(SHADOW_MAX_LENGTH, 6);
    });

    it('leans further the further it gets from the feet, right or left', () => {
        const right = middles(BOX, LIGHT);
        const left = middles(BOX, { ...LIGHT, lean: -0.5 });

        for (let i = 0; i < SHADOW_STRIPS; i += 1) {
            expect(right[i]).toBeGreaterThan(i === 0 ? BOX.x : right[i - 1]);
            expect(left[i] - BOX.x).toBeCloseTo(BOX.x - right[i], 6);
        }
    });

    it('falls straight with no lean', () => {
        middles(BOX, { ...LIGHT, lean: 0 }).forEach((middle) => expect(middle).toBeCloseTo(BOX.x, 6));
    });

    it('is as wide as a box all along, but narrows at both ends for something round', () => {
        stripsOf(BOX, LIGHT).forEach(({ width }) => expect(width).toBe(24));

        const widths = stripsOf({ ...BOX, round: true }, LIGHT).map(({ width }) => width);
        const widest = Math.max(...widths);
        expect(widest).toBeLessThanOrEqual(24);
        expect(widths[0]).toBeLessThan(widest);
        expect(widths[widths.length - 1]).toBeLessThan(widest);
    });
});
