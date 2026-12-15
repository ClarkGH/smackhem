import { createGame, type GameSetup } from './game';
import runGame from './runGame';
import WebDebugOverlay from './platforms/web/overlays/webDebugOverlay';
import showErrorScreen from './platforms/web/overlays/webErrorScreen';
import { createDebugSettings } from './core/settings/debugSettings';

// Platform setup - the other platform is tree-shaken based on build config
const setUpPlatform = async (): Promise<GameSetup> => {
    // __PLATFORM__ is a build-time define from Vite
    if (typeof __PLATFORM__ !== 'undefined' && __PLATFORM__ === 'stub') {
        const { default: createStubPlatform, createChunkUpdater } = await import('./platforms/stub/stubBootstrap.js');
        return { platform: await createStubPlatform(), updateChunks: createChunkUpdater() };
    }

    // Default to web
    const { createWebPlatform, createChunkUpdater } = await import('./platforms/web/webBootstrap.js');
    const platform = await createWebPlatform();
    const setup: GameSetup = { platform, updateChunks: createChunkUpdater(platform.chunkSource) };
    // Dev server only, so released builds have no Debug screen and no F3 overlay
    if (import.meta.env.DEV) {
        setup.debugSettings = createDebugSettings();
        setup.debugOverlay = new WebDebugOverlay(platform.canvas.parentElement ?? document.body);
    }
    return setup;
};

runGame({
    boot: async () => createGame(await setUpPlatform()),
    requestFrame: (callback) => { requestAnimationFrame(callback); },
    showError: (error) => showErrorScreen(document.getElementById('app') ?? document.body, error),
}).catch(console.error);
