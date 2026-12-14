// The 2D scene's ring: x runs 0..ring and wraps. See the scene spike's "The lane".
// Some scenes will have two ends instead. Everything measures x through these so that's one change here, not one per caller.

// Back into 0..ring, however far outside it x is. Never ring itself, never -0.
export const wrapX = (x: number, ring: number): number => ((x % ring) + ring) % ring;

// Signed, the short way round, from b to a. Nothing subtracts two x values directly: it breaks at the seam.
// Exactly half a ring apart has no short way; that comes out positive.
export const dx = (a: number, b: number, ring: number): number => {
    const ahead = wrapX(a - b, ring);
    return ahead > ring / 2 ? ahead - ring : ahead;
};
