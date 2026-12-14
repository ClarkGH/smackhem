import type { DebugOverlay, DebugView } from '../../services/debugOverlay';

/**
 * Stub debug overlay for testing (Rule P-1)
 * Draws nothing, keeps a copy of the last view for assertions (core reuses its object)
 */
export default class NullDebugOverlay implements DebugOverlay {
    public lastView: DebugView | null = null;

    // Each render call, so tests can tell "hidden once" from "hidden every frame"
    public renderCount = 0;

    public render(view: Readonly<DebugView> | null): void {
        this.renderCount += 1;
        if (!view) {
            this.lastView = null;
            return;
        }
        const { world, instance } = view;
        this.lastView = {
            level: view.level,
            side: view.side,
            gameMode: view.gameMode,
            stats: { ...view.stats },
            world: world ? {
                ...world,
                cameraPosition: { ...world.cameraPosition },
                currentChunk: { ...world.currentChunk },
                sunDirection: { ...world.sunDirection },
            } : null,
            instance: instance ? { position: { ...instance.position } } : null,
        };
    }
}
