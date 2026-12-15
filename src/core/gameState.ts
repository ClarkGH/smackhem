import type { Vec3 } from '../types/common';
import type { BattleState } from './battle/battle';
import type { EnemySheetId } from './combat';
import { PLAYER_HEIGHT } from './camera';
import type { SceneFacing } from './scene';

// A union while scenes are hard-coded, so a typo is a compile error. Always <area>.<room> (scene spike, Naming).
export type SceneId = 'debug_home.investigation_room';

// Game-wide: any mode sets and reads them, so a flag set in a 2D zone can change a 3D NPC.
// A union while content is hard-coded, so a typo is a compile error. <area>.<name>: flags belong to their area.
export type FlagId = 'debug_home.has_key' | 'debug_home.unlocked';
// Only true is stored: a cleared flag is deleted, so "not set" has one form and a save never holds false
export type Flags = Partial<Record<FlagId, true>>;

export interface InterpolatedState {
    cameraPosition: Vec3;
    cameraYaw: number;
    cameraPitch: number;
    simulationTime: number;
    instanceCharacterPosition: Vec3;
    // The feet: x along the ring, y height (0 on the floor), z depth (0 at the back). From the spawn on every entry.
    // Nothing blends it between ticks. If anything ever does, it must blend through dx, or a step across the seam slides round the ring.
    scenePosition: Vec3;
    instanceTransitionProgress: number;
    sceneTransitionProgress: number;
}

export type GameMode = 'main_menu' | 'world_3d' | 'instance_3d' | 'scene_2d' | 'battle_25djrpg' | 'game_over';

// TODO: Establish a differentiation between exploration in the world and in the instance
export interface DiscreteState {
    gameMode: GameMode;
    instanceIsActive: boolean;
    instanceIsTransitioning: boolean;
    instanceTransitionDirection: 1 | -1;
    interactTarget: string | null;
    savedCameraState: { position: Vec3; yaw: number; pitch: number } | null;
    sceneIsTransitioning: boolean;
    sceneTransitionDirection: 1 | -1;
    // A step, not blended. From the spawn on every entry
    sceneFacing: SceneFacing;
    // The scene you're in, null outside one. Set on entry. RenderSystem needs its ring; saves (M3) will need it too.
    sceneId: SceneId | null;
    // Only through flags.ts, which keeps "only true is stored"
    flags: Flags;
    isPaused: boolean;
    // From the instance starting to open until it has fully closed, a fight started inside it included.
    // The world's time, movement and look stop while it's set.
    instanceIsOpen: boolean;
    isTransitioningPitch: boolean;
    targetPitch: number;
    // The NPC line on screen, null when nobody is talking. choice is null for a plain line.
    // A plain line closes on Interact or Back. A choice closes when an option is picked, and Back picks No (see GameLoop).
    activeSpeech: { npcId: string; line: string; choice: { options: readonly string[]; selected: number } | null } | null;
    battle: BattleState | null;
    defeatedNpcIds: string[];
    // HP carried between fights by enemies whose sheet keepsDamage (Deathgaze-style, battle.md).
    // By sheet, not placement, since one such enemy can turn up in several places. Missing means full.
    keptEnemyHp: Partial<Record<EnemySheetId, number>>;
}

export interface GameState {
    interpolated: InterpolatedState;
    discrete: DiscreteState;
    timeOfDay: number;
}

export const createGameState = (initialMode: GameMode = 'world_3d'): GameState => ({
    timeOfDay: 0,
    interpolated: {
        cameraPosition: { x: 0, y: PLAYER_HEIGHT, z: 0 },
        cameraYaw: 0,
        cameraPitch: 0,
        simulationTime: 0,
        instanceCharacterPosition: { x: 0, y: 0, z: 0 },
        scenePosition: { x: 0, y: 0, z: 0 },
        instanceTransitionProgress: 0,
        sceneTransitionProgress: 0,
    },
    discrete: {
        gameMode: initialMode,
        instanceIsOpen: false,
        isPaused: false,
        instanceIsActive: false,
        instanceIsTransitioning: false,
        instanceTransitionDirection: 1,
        interactTarget: null,
        savedCameraState: null,
        sceneIsTransitioning: false,
        sceneTransitionDirection: 1,
        sceneFacing: 1,
        sceneId: null,
        flags: {},
        isTransitioningPitch: false,
        targetPitch: 0,
        activeSpeech: null,
        // The fight in progress, null outside one. Built at battle start (flag 1), dropped when it ends.
        battle: null,
        defeatedNpcIds: [],
        keptEnemyHp: {},
    },
});
