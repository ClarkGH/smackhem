declare global {
    var __PLATFORM__: string | undefined;
}

export interface Mat4 {
    elements: Float32Array;
}

export interface Vec3 {
    x: number;
    y: number;
    z: number;
}

// Game-wide: any mode sets and reads them, so a flag set in a 2D zone can change a 3D NPC.
// A union while content is hard-coded, so a typo is a compile error. <area>.<name>: flags belong to their area.
export type FlagId = 'debug_home.has_key' | 'debug_home.unlocked';
// Only true is stored: a cleared flag is deleted, so "not set" has one form and a save never holds false
export type Flags = Partial<Record<FlagId, true>>;

export interface Quaternion {
    x: number;
    y: number;
    z: number;
    w: number;
}
