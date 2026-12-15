import type { SceneLight } from './scene';

// The renderer only fills upright rectangles, so a leaning shadow is a stack of them, each shifted a bit further
export const SHADOW_STRIPS = 5;

// Units toward the front. Keeps a tall door's shadow from covering the lane.
export const SHADOW_MAX_LENGTH = 60;

// What casts it, on the scene's screen
export interface ShadowBody {
    x: number; // its middle
    footY: number; // where it meets the floor
    halfWidth: number;
    height: number;
    round: boolean; // narrows at both ends
}

// Strip i of SHADOW_STRIPS, from the feet toward the front, written into out (M-1)
export const shadowStrip = (
    i: number,
    body: Readonly<ShadowBody>,
    light: Readonly<SceneLight>,
    out: { x: number; y: number; width: number; height: number },
): void => {
    const stripHeight = Math.min(body.height * light.length, SHADOW_MAX_LENGTH) / SHADOW_STRIPS;
    // The strip's middle, as a share of the whole length
    const along = (i + 0.5) / SHADOW_STRIPS;
    const fromCenter = along * 2 - 1;
    const halfWidth = body.round ? body.halfWidth * Math.sqrt(1 - fromCenter * fromCenter) : body.halfWidth;

    /* eslint-disable no-param-reassign */
    out.x = body.x + light.lean * along * stripHeight * SHADOW_STRIPS - halfWidth;
    out.y = body.footY + i * stripHeight;
    out.width = halfWidth * 2;
    out.height = stripHeight;
    /* eslint-enable no-param-reassign */
};
