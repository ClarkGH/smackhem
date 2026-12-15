import { World } from './core/world';
import { GameLoop } from './core/gameLoop';
import { TypeSafeEventBus } from './core/events';
import AudioSystem from './core/audio/audioSystem';
import { AMBIENT_BEDS, BATTLE_START_SOUND, subscribeModeAudio } from './core/audio/modeAudio';
import {
    BATTLE_MUSIC,
    FIELD_MUSIC,
    GAME_OVER_MUSIC,
    NIGHT_FIELD_MUSIC,
    SCENE_MUSIC,
    subscribeModeMusic,
} from './core/audio/modeMusic';
import { DEFEATED_SOUND, HIT_SOUND } from './core/battle/battleSounds';
import { MENU_SELECT_SOUND } from './core/menu/menuSystem';
import { createGameState, type GameState } from './core/gameState';
import {
    parseSettings,
    serializeSettings,
    SETTINGS_STORAGE_KEY,
    type Settings,
} from './core/settings/settings';
import { bindDisplay } from './core/settings/displaySettings';
import { createCamera } from './core/camera';
import type { DebugSettings } from './core/settings/debugSettings';
import type { DebugOverlay } from './services/debugOverlay';
import type { AudioCategory } from './services/audio';
import type { PlatformServices } from './services/platform';
import ChunkRetry from './core/chunkRetry';
import type { ChunkUpdater } from './core/chunkStreamer';

export interface GameSetup {
    platform: PlatformServices;
    updateChunks: ChunkUpdater;
    // Dev only, set up in main.ts with debugSettings: the F3 overlay
    debugOverlay?: DebugOverlay;
    // Adds the pause menu's Debug screen
    debugSettings?: DebugSettings;
}

export interface Game {
    // One turn of the main loop: input, simulation, chunk streaming, render
    frame: () => void;
    gameLoop: GameLoop;
    gameState: GameState;
    eventBus: TypeSafeEventBus;
    settings: Settings;
    world: World;
}

/**
 * Wires a game together on any platform. main.ts runs it on the web every animation frame,
 * and tests run it on the stub platform, so the wiring itself is tested.
 */
export const createGame = async ({
    platform,
    updateChunks,
    debugOverlay,
    debugSettings,
}: GameSetup): Promise<Game> => {
    const world = new World();
    const eventBus = new TypeSafeEventBus();
    const audioSystem = new AudioSystem(platform.audio, eventBus);

    // Saved settings over the defaults, saved again whenever the menu changes one
    const settings = parseSettings(platform.storage.get(SETTINGS_STORAGE_KEY));
    eventBus.subscribe('settings_changed', () => {
        platform.storage.set(SETTINGS_STORAGE_KEY, serializeSettings(settings));
    });
    // Render scale and window size apply now, fullscreen follows the platform
    bindDisplay(eventBus, settings, platform.display);
    // Saved volumes reach the mix buses on the first flush
    (Object.keys(settings.volume) as AudioCategory[]).forEach((category) => {
        eventBus.publish({ type: 'audio_bus_volume_changed', category, volume: settings.volume[category] });
    });

    // Missing audio files are not fatal, the game runs silent (see README)
    const preloads = await Promise.allSettled([
        ...Object.values(AMBIENT_BEDS).map((soundId) => audioSystem.preload(soundId, 'ambient')),
        audioSystem.preload(FIELD_MUSIC.soundId, 'music'),
        audioSystem.preload(NIGHT_FIELD_MUSIC.soundId, 'music'),
        audioSystem.preload(SCENE_MUSIC.soundId, 'music'),
        audioSystem.preload(BATTLE_MUSIC.soundId, 'music'),
        audioSystem.preload(GAME_OVER_MUSIC.soundId, 'music'),
        audioSystem.preload(BATTLE_START_SOUND, 'sfx'),
        audioSystem.preload(HIT_SOUND, 'sfx'),
        audioSystem.preload(DEFEATED_SOUND, 'sfx'),
        audioSystem.preload(MENU_SELECT_SOUND, 'ui'),
    ]);
    preloads.forEach((result) => {
        if (result.status === 'rejected') console.error('Failed to preload audio:', result.reason);
    });

    // Boots into the start-up menu, the world renders frozen behind it
    const gameState = createGameState('main_menu');

    // The ambience and the music start on New Game, when the mode changes to world_3d
    subscribeModeAudio(eventBus, gameState);
    subscribeModeMusic(eventBus, gameState);

    // Chunks around the starting position, before the first frame
    const start = createCamera().position;
    const chunkRetry = new ChunkRetry();
    chunkRetry.updateFinished(await updateChunks(world, start, platform.renderer));
    // The chunk streamed around last, compared as plain numbers every frame (M-1)
    let streamedChunkX = World.getChunkIndex(start.x);
    let streamedChunkZ = World.getChunkIndex(start.z);

    const gameLoop = new GameLoop({
        renderer: platform.renderer,
        input: platform.input,
        world,
        getAspectRatio: platform.getAspectRatio,
        eventBus,
        gameState,
        debugOverlay,
        menuOverlay: platform.menu,
        speechOverlay: platform.speech,
        promptOverlay: platform.prompt,
        battleOverlay: platform.battle,
        settings,
        displayCapabilities: platform.display.capabilities(),
        debugSettings,
    });

    const streamChunks = (retryFailed: boolean): void => {
        updateChunks(world, gameLoop.getCameraPosition(), platform.renderer, retryFailed)
            .then((complete) => chunkRetry.updateFinished(complete))
            .catch((error) => {
                console.error('Error updating chunks:', error);
            });
    };

    // Only where the ground may change: never under a fight, or the instance circle, which could end up inside a solid
    const canRetryChunks = (): boolean => {
        const { gameMode } = gameState.discrete;
        return gameMode === 'world_3d' || gameMode === 'main_menu';
    };

    const frame = (): void => {
        platform.clock.update();
        platform.input.update();
        const dt = platform.clock.getDeltaTime();
        gameLoop.update(dt);

        // Chunk streaming follows the player, only when they enter another chunk or a retry is due.
        // Nothing is allocated on the frames in between (no call, no Promise).
        const position = gameLoop.getCameraPosition();
        const chunkX = World.getChunkIndex(position.x);
        const chunkZ = World.getChunkIndex(position.z);
        if (chunkX !== streamedChunkX || chunkZ !== streamedChunkZ) {
            streamedChunkX = chunkX;
            streamedChunkZ = chunkZ;
            streamChunks(false);
        } else if (canRetryChunks() && chunkRetry.isDue(dt)) {
            streamChunks(true);
        }

        gameLoop.render();
    };

    return {
        frame, gameLoop, gameState, eventBus, settings, world,
    };
};

export default createGame;
