import { describe, it, expect } from 'vitest';
import { dx, wrapX } from './lane';

const RING = 2400;

describe('wrapX', () => {
    it('leaves an x already on the ring alone', () => {
        expect(wrapX(0, RING)).toBe(0);
        expect(wrapX(1200, RING)).toBe(1200);
        expect(wrapX(RING - 0.5, RING)).toBe(RING - 0.5);
    });

    it('wraps the ring\'s own length back to 0', () => {
        expect(wrapX(RING, RING)).toBe(0);
    });

    it('wraps a step past either end round to the other', () => {
        expect(wrapX(RING + 5, RING)).toBe(5);
        expect(wrapX(-5, RING)).toBe(RING - 5);
    });

    it('wraps from more than one ring away', () => {
        expect(wrapX(2 * RING + 3, RING)).toBe(3);
        expect(wrapX(-2 * RING - 3, RING)).toBe(RING - 3);
    });

    it('never gives -0, which would show as "-0" in the debug overlay', () => {
        expect(Object.is(wrapX(-RING, RING), 0)).toBe(true);
    });
});

describe('dx', () => {
    it('is plain subtraction away from the seam', () => {
        expect(dx(1300, 1200, RING)).toBe(100);
        expect(dx(1200, 1300, RING)).toBe(-100);
        expect(dx(700, 700, RING)).toBe(0);
    });

    it('goes the short way across the seam, never the long way round', () => {
        expect(dx(5, RING - 5, RING)).toBe(10);
        expect(dx(RING - 5, 5, RING)).toBe(-10);
    });

    it('treats 0 and the ring\'s length as the same spot', () => {
        expect(dx(RING, 0, RING)).toBe(0);
        expect(dx(0, RING, RING)).toBe(0);
    });

    it('works on x values that haven\'t been wrapped yet', () => {
        expect(dx(RING + 5, 0, RING)).toBe(5);
        expect(dx(-5, 0, RING)).toBe(-5);
    });

    it('stays within half a ring either way', () => {
        for (let a = 0; a < RING; a += 97) {
            for (let b = 0; b < RING; b += 89) {
                const d = dx(a, b, RING);
                expect(d).toBeGreaterThanOrEqual(-RING / 2);
                expect(d).toBeLessThanOrEqual(RING / 2);
            }
        }
    });

    it('lands back on a when b steps by it', () => {
        expect(wrapX(RING - 5 + dx(5, RING - 5, RING), RING)).toBe(5);
    });
});
