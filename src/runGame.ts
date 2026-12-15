import type { Game } from './game';

export interface RunGameOptions {
    boot: () => Promise<Pick<Game, 'frame'>>;
    // Calls back before the next screen refresh, requestAnimationFrame on the web
    requestFrame: (callback: () => void) => void;
    showError: (error: unknown) => void;
}

/**
 * Boots the game and runs its frames. The first error stops it for good:
 * a tick may be half applied, so another frame would run on broken state.
 */
export const runGame = async ({ boot, requestFrame, showError }: RunGameOptions): Promise<void> => {
    const fail = (error: unknown): void => {
        // Logged first, in case showing it fails too
        console.error('The game stopped:', error);
        showError(error);
    };

    let game: Pick<Game, 'frame'>;
    try {
        game = await boot();
    } catch (error) {
        fail(error);
        return;
    }

    const loop = (): void => {
        try {
            game.frame();
        } catch (error) {
            fail(error);
            return;
        }
        requestFrame(loop);
    };
    loop();
};

export default runGame;
