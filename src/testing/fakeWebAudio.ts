import { vi } from 'vitest';

/**
 * Just enough of the Web Audio API and HTMLAudioElement for WebAudioService tests.
 * Time only moves when a test sets currentTime, and sounds only end when a test says so.
 */

export class FakeNode {
    public connected = false;

    public connect(): void {
        this.connected = true;
    }

    public disconnect(): void {
        this.connected = false;
    }
}

// An AudioParam that records its schedule instead of running it. value never moves along a ramp:
// a test sets it to stand for where a ramp has got to.
export class FakeParam {
    public value = 1;

    // Scheduled since the last cancel, oldest first: each value set, and when
    public sets: Array<{ value: number; time: number }> = [];

    // Scheduled since the last cancel, oldest first: the value each ramp reaches, and when
    public ramps: Array<{ value: number; endTime: number }> = [];

    public setValueAtTime(value: number, time: number): void {
        this.value = value;
        this.sets.push({ value, time });
    }

    public linearRampToValueAtTime(value: number, endTime: number): void {
        this.ramps.push({ value, endTime });
    }

    public cancelScheduledValues(): void {
        this.sets = [];
        this.ramps = [];
    }
}

export class FakeGain extends FakeNode {
    public gain = new FakeParam();
}

export class FakeBufferSource extends FakeNode {
    public buffer: { duration: number } | null = null;

    public loop = false;

    public onended: (() => void) | null = null;

    public startOffset: number | null = null;

    public stopped = false;

    // When stop was told to happen, 0 for at once
    public stopTime = 0;

    public start(_when: number, offset: number): void {
        this.startOffset = offset;
    }

    public stop(when: number = 0): void {
        this.stopped = true;
        this.stopTime = when;
    }

    // Test-only: the sound played to its end
    public end(): void {
        this.onended?.();
    }
}

// Whether the browser lets audio start now: FakeAudio.play() and FakeAudioContext.resume() are refused when not
export const audioPlayback = { allowed: true };

export class FakeAudioContext {
    public currentTime = 0;

    public state: 'suspended' | 'running' = 'suspended';

    public destination = new FakeNode();

    public sources: FakeBufferSource[] = [];

    public gains: FakeGain[] = [];

    public decodeDuration = 2;

    public createGain(): FakeGain {
        const gain = new FakeGain();
        this.gains.push(gain);
        return gain;
    }

    public createBufferSource(): FakeBufferSource {
        const source = new FakeBufferSource();
        this.sources.push(source);
        return source;
    }

    public createMediaElementSource(): FakeNode {
        return new FakeNode();
    }

    public async decodeAudioData(): Promise<{ duration: number }> {
        return { duration: this.decodeDuration };
    }

    // Refused, a browser leaves the promise waiting rather than rejecting it
    public resume(): Promise<void> {
        if (!audioPlayback.allowed) return new Promise(() => {});
        this.state = 'running';
        return Promise.resolve();
    }
}

export class FakeAudio {
    public static created: FakeAudio[] = [];

    public src: string;

    public loop = false;

    public paused = true;

    public currentTime = 0;

    public playCalls = 0;

    private listeners = new Map<string, Array<() => void>>();

    constructor(src: string) {
        this.src = src;
        FakeAudio.created.push(this);
    }

    public play(): Promise<void> {
        this.playCalls += 1;
        if (!audioPlayback.allowed) {
            const error = new Error('play() needs a user gesture');
            error.name = 'NotAllowedError';
            return Promise.reject(error);
        }
        this.paused = false;
        return Promise.resolve();
    }

    public pause(): void {
        this.paused = true;
    }

    public addEventListener(type: string, listener: () => void): void {
        const list = this.listeners.get(type) ?? [];
        list.push(listener);
        this.listeners.set(type, list);
    }

    public removeAttribute(name: string): void {
        if (name === 'src') this.src = '';
    }

    public load(): void {
        // Nothing to reload in a fake
    }

    // Test-only: the element fires an event ('ended', 'error')
    public dispatch(type: string): void {
        (this.listeners.get(type) ?? []).forEach((listener) => listener());
    }
}

/**
 * Installs the fakes as globals. fetch fails for paths containing "missing".
 * Globals are restored after each test by the vitest config (unstubGlobals).
 */
export const installFakeWebAudio = (): { fetchCalls: string[] } => {
    const fetchCalls: string[] = [];
    FakeAudio.created = [];
    audioPlayback.allowed = true;
    vi.stubGlobal('Audio', FakeAudio);
    vi.stubGlobal('fetch', async (url: string) => {
        fetchCalls.push(url);
        return {
            ok: !url.includes('missing'),
            arrayBuffer: async () => new ArrayBuffer(8),
        };
    });
    return { fetchCalls };
};
