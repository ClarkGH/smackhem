// Seconds
export const FIRST_RETRY_WAIT = 2;
export const MAX_RETRY_WAIT = 30;

/**
 * When to ask again for chunks that couldn't be fetched. One timer for all of them, waiting twice as long
 * after each failure. Counts the engine clock's frame time, not ticks, so it runs behind menus too.
 */
export default class ChunkRetry {
    private wait = FIRST_RETRY_WAIT;

    // 0 when nothing is scheduled
    private remaining = 0;

    public updateFinished(complete: boolean): void {
        if (complete) {
            this.wait = FIRST_RETRY_WAIT;
            this.remaining = 0;
            return;
        }
        // Already waiting: crossing chunks meanwhile doesn't push the retry back
        if (this.remaining > 0) return;
        this.remaining = this.wait;
        this.wait = Math.min(this.wait * 2, MAX_RETRY_WAIT);
    }

    // True once per wait, on the frame it runs out
    public isDue(dt: number): boolean {
        if (this.remaining <= 0) return false;
        this.remaining -= dt;
        return this.remaining <= 0;
    }
}
