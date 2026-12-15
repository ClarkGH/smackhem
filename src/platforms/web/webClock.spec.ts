import {
    describe,
    it,
    expect,
    beforeEach,
    vi,
} from 'vitest';
import WebClock from './webClock';

describe('WebClock', () => {
    // What performance.now() answers, in milliseconds
    let nowMs: number;
    let clock: WebClock;

    const advance = (ms: number): void => {
        nowMs += ms;
        clock.update();
    };

    beforeEach(() => {
        nowMs = 5000;
        vi.spyOn(performance, 'now').mockImplementation(() => nowMs);
        clock = new WebClock();
    });

    it('tells the time in seconds, like the stub clock', () => {
        expect(clock.getTime()).toBe(5);

        advance(250);

        expect(clock.getTime()).toBe(5.25);
    });

    it('moves the time on by each frame\'s delta', () => {
        const start = clock.getTime();
        let total = 0;

        [16, 17, 250].forEach((ms) => {
            advance(ms);
            total += clock.getDeltaTime();
        });

        expect(total).toBeCloseTo(0.283, 10);
        expect(clock.getTime() - start).toBeCloseTo(total, 10);
    });

    it('has no delta before the first update, and stands still between updates', () => {
        expect(clock.getDeltaTime()).toBe(0);
        const before = clock.getTime();

        nowMs += 100;

        expect(clock.getTime()).toBe(before);
        expect(clock.getDeltaTime()).toBe(0);
    });
});
