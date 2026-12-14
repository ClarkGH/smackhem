import type { Vec3 } from '../types/common';

/**
 * What the F3 debug overlay shows, built by core and drawn by the overlay.
 * Core fills one view in place and sends it every frame while shown. A null section isn't drawn.
 */
export interface DebugView {
    gameMode: string;
    // Null in modes with no world (menus, battle)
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
    }> | null;
    // Null outside the instance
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
