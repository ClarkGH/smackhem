import {
    describe,
    it,
    expect,
    beforeEach,
    vi,
} from 'vitest';
import WebDebugOverlay, { formatDebugView } from './webDebugOverlay';
import type { DebugView } from '../../../services/debugOverlay';
import { FakeElement, installFakeDom } from '../../../testing/fakeDom';

const worldView = (): DebugView => ({
    gameMode: 'world_3d',
    world: {
        cameraPosition: { x: 1.5, y: -0.25, z: 12 },
        // A quarter turn: east
        yaw: Math.PI / 2,
        pitch: -0.1,
        currentChunk: { x: 0, z: 1, hasContent: true },
        timeOfDay: 0.5,
        sunDirection: { x: 0, y: 1, z: 0 },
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

    it('reads 0.5 as noon and a straight-up sun as 90° up', () => {
        const text = formatDebugView(worldView());

        expect(text).toContain('time   12:00');
        expect(text).toContain('sun    90° up');
    });

    it('says how far below the horizon the sun is at night', () => {
        const view = worldView();
        view.world = { ...view.world!, sunDirection: { x: 0, y: -0.5, z: Math.sqrt(0.75) } };

        expect(formatDebugView(view)).toContain('sun    30° below');
    });

    it('marks an empty chunk', () => {
        const view = worldView();
        view.world = { ...view.world!, currentChunk: { x: -2, z: 3, hasContent: false } };

        expect(formatDebugView(view)).toContain('chunk  -2,3  empty');
    });

    it('shows only the mode when there is no world', () => {
        expect(formatDebugView({ gameMode: 'main_menu', world: null, instance: null })).toBe('mode   main_menu');
    });

    it('adds the instance position in its own section', () => {
        const view = { ...worldView(), instance: { position: { x: 0, y: 0.5, z: -1 } } };

        expect(formatDebugView(view)).toContain('\n\ninst    +0.00   +0.50   -1.00');
    });
});

describe('WebDebugOverlay', () => {
    let overlay: WebDebugOverlay;
    let panel: FakeElement & { textContent?: string };
    let now: number;

    beforeEach(() => {
        installFakeDom();
        vi.stubGlobal('getComputedStyle', () => ({ position: 'relative' }));
        const container = new FakeElement();
        now = 0;
        overlay = new WebDebugOverlay(container as unknown as HTMLElement, () => now);
        [panel] = container.children;
    });

    it('starts hidden', () => {
        expect(panel.style.display).toBe('none');
    });

    it('shows the text on the first view', () => {
        overlay.render(worldView());

        expect(panel.style.display).toBe('block');
        expect(panel.textContent).toContain('mode   world_3d');
    });

    it('changes the text about 5 times a second, not every frame', () => {
        overlay.render(worldView());
        const menu = { gameMode: 'main_menu', world: null, instance: null };

        now = 100;
        overlay.render(menu);
        expect(panel.textContent).toContain('world_3d');

        now = 200;
        overlay.render(menu);
        expect(panel.textContent).toBe('mode   main_menu');
    });

    it('hides on null, and draws at once when shown again', () => {
        overlay.render(worldView());

        overlay.render(null);
        expect(panel.style.display).toBe('none');

        now = 50;
        overlay.render({ gameMode: 'main_menu', world: null, instance: null });
        expect(panel.style.display).toBe('block');
        expect(panel.textContent).toBe('mode   main_menu');
    });
});
