import { TypeSafeEventBus } from '../core/events';
import { createGameState, type GameMode, type GameState } from '../core/gameState';
import { FIXED_DT, GameLoop } from '../core/gameLoop';
import { createDefaultSettings, type Settings } from '../core/settings/settings';
import type { DebugSettings } from '../core/settings/debugSettings';
import { World } from '../core/world';
import { setFlag } from '../core/flags';
import { INVESTIGATION_ROOM, SCENE_PLAYER_HALF } from '../core/scene';
import NullRenderer from '../platforms/stub/nullRenderer';
import NullMenuOverlay from '../platforms/stub/nullMenuOverlay';
import NullSpeechOverlay from '../platforms/stub/nullSpeechOverlay';
import NullPromptOverlay from '../platforms/stub/nullPromptOverlay';
import NullBattleOverlay from '../platforms/stub/nullBattleOverlay';
import NullDebugOverlay from '../platforms/stub/nullDebugOverlay';
import StubInput from '../platforms/stub/stubInput';
import type { DisplayCapabilities } from '../services/display';
import type { PlayerIntent } from '../services/input';
import {
    ChunkLoader, type EntranceJSON, type MeshJSON, type NpcJSON,
} from '../core/chunkLoader';

export { FIXED_DT };

interface ChunkContent {
    meshes?: MeshJSON[];
    npcs?: NpcJSON[];
    entrances?: EntranceJSON[];
}

/**
 * Scenario harness: the real GameLoop on the stub platform, stepped one fixed tick per frame.
 *
 * Timing rules worth knowing:
 * - A frame runs update() then render(), like main.ts.
 * - Events are flushed at the end of every tick. Requests published while handling an event
 *   (e.g. modeAudio reacting to game_mode_changed) are handled on the next tick's flush.
 *   A frame that runs no tick flushes nothing.
 * - StubInput clears edge actions (interact, back, menu, ...) once read, like the web input service,
 *   so press() is a single press.
 */
export interface Scenario {
    input: StubInput;
    gameState: GameState;
    gameLoop: GameLoop;
    eventBus: TypeSafeEventBus;
    overlay: NullMenuOverlay;
    speech: NullSpeechOverlay;
    prompt: NullPromptOverlay;
    battleOverlay: NullBattleOverlay;
    // The F3 overlay, always wired here, as in a dev build
    debugOverlay: NullDebugOverlay;
    renderer: NullRenderer;
    settings: Settings;
    // Empty to start, tests add chunks to it
    world: World;
    // One frame with these inputs. Edge actions are pressed once, held ones (move, lookRate) stay set.
    press: (intent: Partial<PlayerIntent>) => void;
    // Frames of exactly one fixed tick each
    tick: (count?: number) => void;
    // One frame of any length, for testing frames that run zero or several ticks
    frame: (seconds: number) => void;
    // Clicks a visible menu item by its label, as the overlay's hit-test would
    click: (label: string) => void;
    // Pause -> Debug -> Enter 2D Scene, then one tick so the transition starts. Needs debugSettings.
    enterScene: () => void;
    // Out through the investigation room's door, as a player leaves. The door stays unlocked afterward.
    leaveScene: () => void;
    // Loads a chunk at grid (x, z) through the real ChunkLoader, as if it came from a file, and adds it to the world
    addChunk: (content: ChunkContent, x?: number, z?: number) => void;
}

export interface ScenarioOptions {
    mode?: GameMode;
    settings?: Settings;
    displayCapabilities?: DisplayCapabilities;
    debugSettings?: DebugSettings;
}

export const createScenario = (options: ScenarioOptions = {}): Scenario => {
    const input = new StubInput();
    const gameState = createGameState(options.mode);
    const eventBus = new TypeSafeEventBus();
    const overlay = new NullMenuOverlay();
    const speech = new NullSpeechOverlay();
    const prompt = new NullPromptOverlay();
    const battleOverlay = new NullBattleOverlay();
    const debugOverlay = new NullDebugOverlay();
    const settings = options.settings ?? createDefaultSettings();
    const renderer = new NullRenderer();
    const world = new World();
    const gameLoop = new GameLoop({
        renderer,
        input,
        world,
        getAspectRatio: () => 16 / 9,
        eventBus,
        gameState,
        debugOverlay,
        menuOverlay: overlay,
        speechOverlay: speech,
        promptOverlay: prompt,
        battleOverlay,
        settings,
        displayCapabilities: options.displayCapabilities,
        debugSettings: options.debugSettings,
    });
    // Like the first frame in main.ts, so the overlay starts with the menu (if any)
    gameLoop.render();

    const frame = (seconds: number): void => {
        gameLoop.update(seconds);
        gameLoop.render();
    };

    const tick = (count = 1): void => {
        for (let i = 0; i < count; i += 1) frame(FIXED_DT);
    };

    const press = (intent: Partial<PlayerIntent>): void => {
        input.setIntent(intent);
        tick();
    };

    const click = (label: string): void => {
        const index = overlay.lastView?.items.findIndex((item) => item.label === label) ?? -1;
        if (index < 0) throw new Error(`No menu item "${label}" on screen`);
        press({ menuPointer: { index, clicked: true } });
    };

    const enterScene = (): void => {
        press({ menu: true });
        click('Debug');
        click('Enter 2D Scene');
        tick();
    };

    const leaveScene = (): void => {
        const { discrete, interpolated } = gameState;
        const door = INVESTIGATION_ROOM.interactables.find((item) => item.id === 'debug_home.locked_door');
        if (!door) throw new Error('leaveScene: the investigation room has no door');
        const { center, half } = door.box;
        setFlag(discrete.flags, 'debug_home.unlocked');
        interpolated.scenePosition.x = center.x;
        interpolated.scenePosition.z = center.z + half.z + SCENE_PLAYER_HALF.z;
        tick();
        press({ interact: true });
        if (discrete.gameMode !== 'world_3d') throw new Error(`leaveScene: still in ${discrete.gameMode}`);
    };

    const addChunk = (content: ChunkContent, x = 0, z = 0): void => {
        const json = JSON.stringify({
            version: 2, id: World.getChunkID(x, z), meshes: content.meshes ?? [], npcs: content.npcs, entrances: content.entrances,
        });
        world.addChunk(new ChunkLoader().loadChunkFromJSON(json, x, z, renderer));
    };

    return {
        input,
        gameState,
        gameLoop,
        eventBus,
        overlay,
        speech,
        prompt,
        battleOverlay,
        debugOverlay,
        renderer,
        settings,
        world,
        press,
        tick,
        frame,
        click,
        enterScene,
        leaveScene,
        addChunk,
    };
};
