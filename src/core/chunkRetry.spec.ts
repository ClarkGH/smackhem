import { describe, it, expect } from 'vitest';
import ChunkRetry, { FIRST_RETRY_WAIT, MAX_RETRY_WAIT } from './chunkRetry';

// Seconds until it's due, in quarter-second frames
const waitFor = (retry: ChunkRetry): number => {
    for (let seconds = 0.25; seconds <= 120; seconds += 0.25) {
        if (retry.isDue(0.25)) return seconds;
    }
    return Infinity;
};

describe('ChunkRetry', () => {
    it('is never due while every chunk has loaded', () => {
        const retry = new ChunkRetry();
        expect(waitFor(retry)).toBe(Infinity);

        retry.updateFinished(true);

        expect(waitFor(retry)).toBe(Infinity);
    });

    it('is due once per failed update, waiting twice as long each time up to the limit', () => {
        const retry = new ChunkRetry();
        const waits: number[] = [];

        for (let i = 0; i < 6; i += 1) {
            retry.updateFinished(false);
            waits.push(waitFor(retry));
        }

        expect(waits).toEqual([FIRST_RETRY_WAIT, 4, 8, 16, MAX_RETRY_WAIT, MAX_RETRY_WAIT]);
        expect(waitFor(retry)).toBe(Infinity);
    });

    it('starts from the short wait again after everything has loaded', () => {
        const retry = new ChunkRetry();
        retry.updateFinished(false);
        waitFor(retry);
        retry.updateFinished(false);
        retry.updateFinished(true);
        expect(waitFor(retry)).toBe(Infinity);

        retry.updateFinished(false);

        expect(waitFor(retry)).toBe(FIRST_RETRY_WAIT);
    });

    it('isn\'t pushed back by another update finishing while it waits', () => {
        const retry = new ChunkRetry();
        retry.updateFinished(false);
        expect(retry.isDue(FIRST_RETRY_WAIT - 0.5)).toBe(false);

        retry.updateFinished(false);

        expect(retry.isDue(0.5)).toBe(true);
    });
});
