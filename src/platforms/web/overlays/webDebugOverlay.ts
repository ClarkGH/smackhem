import type { DebugOverlay, DebugView } from '../../../services/debugOverlay';
import type { Vec3 } from '../../../types/common';

// Text changes about 5 times a second: fast enough to follow, slow enough to read
const TEXT_REFRESH_MS = 200;

// Color only for trouble, so it means something when it shows
const FPS_WARN = 50;
const FPS_BAD = 30;
const WARN_COLOR = '#e5c07b';
const BAD_COLOR = '#ef6b73';

const DEG_PER_RAD = 180 / Math.PI;

// Signed and padded, so columns stay put as signs flip
const signed = (value: number, digits: number, width: number): string => (
    (value >= 0 ? '+' : '') + value.toFixed(digits)
).padStart(width);

const vec = (v: Readonly<Vec3>): string => `${signed(v.x, 2, 7)} ${signed(v.y, 2, 7)} ${signed(v.z, 2, 7)}`;

// Yaw 0 faces north, turning east as it grows, as the old HUD read it
const CARDINALS = ['N', 'E', 'S', 'W'];

const clock = (timeOfDay: number): string => {
    const minutes = Math.floor(timeOfDay * 24 * 60);
    return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
};

// The frame rate line, from the frames averaged since the last refresh
export const formatStats = (frames: number, totalMs: number): string => {
    if (frames === 0 || totalMs <= 0) return '  - fps      - ms';
    const fps = (frames * 1000) / totalMs;
    return `${fps.toFixed(0).padStart(3)} fps  ${(totalMs / frames).toFixed(1).padStart(5)} ms`;
};

export const fpsColor = (frames: number, totalMs: number): string => {
    if (frames === 0 || totalMs <= 0) return '';
    const fps = (frames * 1000) / totalMs;
    if (fps < FPS_BAD) return BAD_COLOR;
    return fps < FPS_WARN ? WARN_COLOR : '';
};

// Everything under the frame rate line, one row per line, a blank line between sections
export const formatDebugView = (view: Readonly<DebugView>): string => {
    const { chunksLoaded } = view.stats;
    const rows = [`loaded ${chunksLoaded} chunk${chunksLoaded === 1 ? '' : 's'}`];
    if (view.level === 'stats') return rows[0];
    rows.push(`mode   ${view.gameMode}`);

    const { world, instance } = view;
    if (world) {
        const yawDeg = (((world.yaw * DEG_PER_RAD) % 360) + 360) % 360;
        const cardinal = CARDINALS[Math.round(yawDeg / 90) % 4];
        const { currentChunk } = world;
        const sunDeg = Math.asin(Math.max(-1, Math.min(1, world.sunDirection.y))) * DEG_PER_RAD;
        const sun = sunDeg >= 0 ? `${sunDeg.toFixed(0)}° up` : `${(-sunDeg).toFixed(0)}° below`;
        // Rounded first, so a strength under 0.5% reads as none rather than "shadows 0%"
        const percent = Math.round(world.shadowStrength * 100);
        const shadows = percent > 0 ? `shadows ${percent}%` : 'no shadows';
        rows.push(
            '',
            `pos   ${vec(world.cameraPosition)}`,
            `chunk  ${currentChunk.x},${currentChunk.z}  ${currentChunk.hasContent ? 'json' : 'empty'}`,
            `face   ${cardinal} ${yawDeg.toFixed(1).padStart(5)}°  pitch ${signed(world.pitch * DEG_PER_RAD, 1, 6)}°`,
            `time   ${clock(world.timeOfDay)} (${world.timeOfDay.toFixed(3)})`,
            `sun    ${sun}`,
            `light  ${world.shadowCaster}, ${shadows}`,
        );
    }
    if (instance) {
        rows.push('', `inst  ${vec(instance.position)}`);
    }
    return rows.join('\n');
};

/**
 * Web debug overlay: the F3 panel, DOM text so it stays sharp at any Render Scale.
 * Under the pause menu (z 900), so an open menu covers it.
 * Paced by the frame times core sends, so it needs no timer of its own.
 */
export default class WebDebugOverlay implements DebugOverlay {
    private readonly panel: HTMLPreElement;

    private readonly statsRow: HTMLSpanElement;

    private readonly body: HTMLSpanElement;

    // The frames since the text last changed, averaged into the frame rate line
    private windowFrames = 0;

    private windowMs = 0;

    // So the first view after showing draws at once
    private shown = false;

    // Where the panel is now, so its style only changes when the side does
    private side: 'left' | 'right' = 'left';

    constructor(container: HTMLElement) {
        if (getComputedStyle(container).position === 'static') {
            container.style.position = 'relative';
        }

        const panel = document.createElement('pre');
        Object.assign(panel.style, {
            position: 'absolute',
            display: 'none',
            top: '8px',
            left: '8px',
            zIndex: '800',
            margin: '0',
            padding: '8px 10px',
            background: 'rgba(8, 10, 16, 0.72)',
            borderRadius: '4px',
            color: '#d7dde8',
            font: '12px/1.45 ui-monospace, Menlo, Consolas, monospace',
            fontVariantNumeric: 'tabular-nums',
            whiteSpace: 'pre',
            pointerEvents: 'none',
        });
        const statsRow = document.createElement('span');
        const body = document.createElement('span');
        panel.appendChild(statsRow);
        panel.appendChild(body);
        container.appendChild(panel);
        this.panel = panel;
        this.statsRow = statsRow;
        this.body = body;
    }

    public render(view: Readonly<DebugView> | null): void {
        if (!view) {
            this.panel.style.display = 'none';
            this.shown = false;
            this.windowFrames = 0;
            this.windowMs = 0;
            return;
        }
        this.windowFrames += 1;
        this.windowMs += view.stats.frameMs;
        if (this.shown && this.windowMs < TEXT_REFRESH_MS) return;

        this.statsRow.textContent = formatStats(this.windowFrames, this.windowMs);
        this.statsRow.style.color = fpsColor(this.windowFrames, this.windowMs);
        this.body.textContent = `\n${formatDebugView(view)}`;
        if (view.side !== this.side) {
            this.side = view.side;
            this.panel.style.left = view.side === 'left' ? '8px' : '';
            this.panel.style.right = view.side === 'right' ? '8px' : '';
        }
        this.windowFrames = 0;
        this.windowMs = 0;
        if (!this.shown) {
            this.panel.style.display = 'block';
            this.shown = true;
        }
    }
}
