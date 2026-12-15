import {
    describe,
    it,
    expect,
    beforeEach,
    vi,
} from 'vitest';
import runGame from './runGame';

describe('runGame', () => {
    const broken = new Error('broken');
    let frame: ReturnType<typeof vi.fn<() => void>>;
    let showError: ReturnType<typeof vi.fn<(error: unknown) => void>>;
    // The frames asked for and not run yet
    let queue: (() => void)[];

    const start = (boot: () => Promise<{ frame: () => void }>): Promise<void> => runGame({
        boot,
        requestFrame: (callback) => { queue.push(callback); },
        showError,
    });

    const nextFrame = (): void => {
        const callback = queue.shift();
        if (!callback) throw new Error('No frame was asked for');
        callback();
    };

    beforeEach(() => {
        frame = vi.fn<() => void>();
        showError = vi.fn<(error: unknown) => void>();
        queue = [];
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    it('runs one frame at a time, asking for the next after each', async () => {
        await start(async () => ({ frame }));
        expect(frame).toHaveBeenCalledTimes(1);
        expect(queue).toHaveLength(1);

        nextFrame();

        expect(frame).toHaveBeenCalledTimes(2);
        expect(queue).toHaveLength(1);
        expect(showError).not.toHaveBeenCalled();
    });

    it('shows a failed boot, and runs no frames', async () => {
        await start(() => Promise.reject(broken));

        expect(showError.mock.calls).toEqual([[broken]]);
        expect(queue).toHaveLength(0);
    });

    it('shows a boot that throws before it returns a promise', async () => {
        await start(() => { throw broken; });

        expect(showError.mock.calls).toEqual([[broken]]);
    });

    it('shows an error in the first frame once, and stops', async () => {
        frame.mockImplementation(() => { throw broken; });

        await start(async () => ({ frame }));

        expect(showError.mock.calls).toEqual([[broken]]);
        expect(queue).toHaveLength(0);
    });

    it('shows an error in a later frame once, and stops', async () => {
        await start(async () => ({ frame }));
        frame.mockImplementation(() => { throw broken; });

        nextFrame();

        expect(showError.mock.calls).toEqual([[broken]]);
        expect(queue).toHaveLength(0);
    });

    it('logs the error even when showing it fails too', async () => {
        showError.mockImplementation(() => { throw new Error('no page'); });

        await start(() => Promise.reject(broken)).catch(() => {});

        expect(console.error).toHaveBeenCalledWith(expect.any(String), broken);
    });
});
