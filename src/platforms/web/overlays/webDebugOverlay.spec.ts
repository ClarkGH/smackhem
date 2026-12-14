import {
    describe,
    it,
    expect,
    beforeEach,
    vi,
} from 'vitest';
import WebDebugOverlay, { formatDebugView, formatStats, fpsColor } from './webDebugOverlay';
import type { DebugView } from '../../../services/debugOverlay';
import { FakeElement, installFakeDom } from '../../../testing/fakeDom';

// A frame of 1000/60 ms: steady 60 fps
const FRAME_60 = 1000 / 60;

const menuView = (frameMs = FRAME_60): DebugView => ({
    level: 'full', side: 'left', gameMode: 'main_menu', stats: { frameMs, chunksLoaded: 0 }, world: null, instance: null,
});

const worldView = (): DebugView => ({
    level: 'full',
    side: 'left',
    gameMode: 'world_3d',
    stats: { frameMs: FRAME_60, chunksLoaded: 9 },
    world: {
        cameraPosition: { x: 1.5, y: -0.25, z: 12 },
        // A quarter turn: east
        yaw: Math.PI / 2,
        pitch: -0.1,
        currentChunk: { x: 0, z: 1, hasContent: true },
        timeOfDay: 0.5,
        sunDirection: { x: 0, y: 1, z: 0 },
        shadowCaster: 'sun',
        shadowStrength: 1,
    },
    instance: null,
});

describe('formatDebugView', () => {
    it('signs and pads positions so the columns stay put', () => {
        expect(formatDebugView(worldView())).toContain('pos     +1.50   -0.25  +12.00');
    });

    it('shows facing as a compass point and degrees, and pitch in degrees', () => {
        expect(formatDebugView(worldView())).toContain('face   E  90.0°  pitch   -5.7°');
    });

    it('reads 0.5 as noon, keeping the 0..1 value, and a straight-up sun as 90° up', () => {
        const text = formatDebugView(worldView());

        expect(text).toContain('time   12:00 (0.500)');
        expect(text).toContain('sun    90° up');
    });

    it('says how far below the horizon the sun is at night', () => {
        const view = worldView();
        view.world = { ...view.world!, sunDirection: { x: 0, y: -0.5, z: Math.sqrt(0.75) } };

        expect(formatDebugView(view)).toContain('sun    30° below');
    });

    it('names the shadow caster and its strength', () => {
        const view = worldView();
        view.world = { ...view.world!, shadowCaster: 'moon', shadowStrength: 0.4 };

        expect(formatDebugView(view)).toContain('light  moon, shadows 40%');
    });

    it('says no shadows rather than 0%', () => {
        const view = worldView();
        view.world = { ...view.world!, shadowStrength: 0.004 };

        expect(formatDebugView(view)).toContain('light  sun, no shadows');
    });

    it('marks an empty chunk', () => {
        const view = worldView();
        view.world = { ...view.world!, currentChunk: { x: -2, z: 3, hasContent: false } };

        expect(formatDebugView(view)).toContain('chunk  -2,3  empty');
    });

    it('shows only the chunk count and the mode when there is no world', () => {
        expect(formatDebugView(menuView())).toBe('loaded 0 chunks\nmode   main_menu');
    });

    it('shows only the chunk count at Stats, not the mode', () => {
        expect(formatDebugView({ ...worldView(), level: 'stats', world: null })).toBe('loaded 9 chunks');
    });

    it('counts the loaded chunks, one chunk without an s', () => {
        expect(formatDebugView(worldView())).toContain('loaded 9 chunks');

        const one = menuView();
        one.stats = { ...one.stats, chunksLoaded: 1 };
        expect(formatDebugView(one)).toContain('loaded 1 chunk\n');
    });

    it('adds the instance position in its own section', () => {
        const view = { ...worldView(), instance: { position: { x: 0, y: 0.5, z: -1 } } };

        expect(formatDebugView(view)).toContain('\n\ninst    +0.00   +0.50   -1.00');
    });
});

describe('formatStats', () => {
    it('averages frames over the time they took', () => {
        // 10 frames in 200 ms
        expect(formatStats(10, 200)).toBe(' 50 fps   20.0 ms');
    });

    it('shows a dash rather than dividing by zero', () => {
        expect(formatStats(0, 0)).toBe('  - fps      - ms');
        expect(formatStats(3, 0)).toBe('  - fps      - ms');
    });

    it('colors only under 50 fps, and differently under 30', () => {
        expect(fpsColor(12, 200)).toBe('');
        expect(fpsColor(9, 200)).not.toBe('');
        expect(fpsColor(5, 200)).not.toBe(fpsColor(9, 200));
    });
});

type FakeText = FakeElement & { textContent?: string };

describe('WebDebugOverlay', () => {
    let overlay: WebDebugOverlay;
    let panel: FakeElement;
    let statsRow: FakeText;
    let body: FakeText;

    // Frames at a steady length until about 200 ms have passed, for one refresh
    const renderFor = (view: DebugView, totalMs: number): void => {
        for (let ms = 0; ms < totalMs - 1e-9; ms += view.stats.frameMs) overlay.render(view);
    };

    beforeEach(() => {
        installFakeDom();
        vi.stubGlobal('getComputedStyle', () => ({ position: 'relative' }));
        const container = new FakeElement();
        overlay = new WebDebugOverlay(container as unknown as HTMLElement);
        [panel] = container.children;
        [statsRow, body] = panel.children;
    });

    it('starts hidden', () => {
        expect(panel.style.display).toBe('none');
    });

    it('shows the text on the first view', () => {
        overlay.render(worldView());

        expect(panel.style.display).toBe('block');
        expect(body.textContent).toContain('mode   world_3d');
    });

    it('changes the text about 5 times a second, not every frame', () => {
        overlay.render(worldView());

        // 20 ms frames, so five add up to exactly 100
        renderFor(menuView(20), 100);
        expect(body.textContent).toContain('world_3d');

        renderFor(menuView(20), 100);
        expect(body.textContent).toBe('\nloaded 0 chunks\nmode   main_menu');
    });

    it('averages the frames since the last refresh into the frame rate', () => {
        overlay.render(menuView());

        renderFor(menuView(25), 200);

        expect(statsRow.textContent).toBe(' 40 fps   25.0 ms');
        expect(statsRow.style.color).not.toBe('');
    });

    it('shows a stall at its real length', () => {
        overlay.render(menuView());

        overlay.render(menuView(1000));

        expect(statsRow.textContent).toBe('  1 fps  1000.0 ms');
    });

    it('moves to the top-right corner and back', () => {
        overlay.render({ ...menuView(), side: 'right' });
        expect(panel.style.left).toBe('');
        expect(panel.style.right).toBe('8px');

        // 20 ms frames, so ten add up to exactly 200
        renderFor(menuView(20), 200);
        expect(panel.style.left).toBe('8px');
        expect(panel.style.right).toBe('');
    });

    it('hides on null, and draws at once when shown again, without the frames from before', () => {
        overlay.render(worldView());
        renderFor(menuView(100), 100);

        overlay.render(null);
        expect(panel.style.display).toBe('none');

        overlay.render(menuView());
        expect(panel.style.display).toBe('block');
        expect(body.textContent).toBe('\nloaded 0 chunks\nmode   main_menu');
        expect(statsRow.textContent).toBe(' 60 fps   16.7 ms');
    });
});
