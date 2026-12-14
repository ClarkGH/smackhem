import type { Vec3 } from '../types/common';

/**
 * What the F3 debug overlay shows, built by core and drawn by the overlay.
 * Core fills one view in place and sends it every frame while shown. A null section isn't drawn.
 */
export interface DebugView {
    // Stats sends world and instance as null and draws only the stats
    level: 'stats' | 'full';
    // The top corner it sits in
    side: 'left' | 'right';
    gameMode: string;
    // Every mode. The clock's frame time before the catch-up cap, so a stall shows at its real length.
    // chunksLoaded counts every chunk in the world, the plain floors for chunks with no file included
    stats: Readonly<{ frameMs: number; chunksLoaded: number }>;
    // Null in modes with no world (menus, battle), and at Stats
    world: Readonly<{
        cameraPosition: Readonly<Vec3>;
        // Radians
        yaw: number;
        pitch: number;
        currentChunk: Readonly<{ x: number; z: number; hasContent: boolean }>;
        // 0..1 through the day, 0.5 is noon
        timeOfDay: number;
        // Towards the sun, unit length. Below 0 on y is under the horizon
        sunDirection: Readonly<Vec3>;
        // The body shadows come from this frame: the more visible of the two
        shadowCaster: 'sun' | 'moon';
        // 0..1, 0 means no shadows: the caster is low or below the horizon
        shadowStrength: number;
    }> | null;
    // Null outside the instance, and at Stats
    instance: Readonly<{ position: Readonly<Vec3> }> | null;
}

/**
 * Debug overlay interface
 * Draws the view core describes. Reads it during render and keeps nothing: core reuses it next frame.
 */
export interface DebugOverlay {
    // null hides it
    render(view: Readonly<DebugView> | null): void;
}
