import { wrapX } from './lane';
import { SCENE_WIDTH_PX, type BackdropBlock } from './scene';

// A slower layer gets a ring that much shorter, so it finishes a lap exactly when you do and always meets at the seam
export const layerRing = (ring: number, scroll: number): number => ring * scroll;

// The screen x of the left edge of a block's leftmost copy that can show. The rest follow every layerRing,
// since a layer's ring can be shorter than the screen.
export const firstBlockLeft = (
    block: Readonly<BackdropBlock>,
    scroll: number,
    cameraX: number,
    ring: number,
): number => {
    const left = SCENE_WIDTH_PX / 2 + block.x - cameraX * scroll;
    // Wrapped from one width off screen, so a block half past the left edge isn't dropped
    return wrapX(left + block.width, layerRing(ring, scroll)) - block.width;
};
