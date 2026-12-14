import type { GameMode, GameState, SceneId } from './gameState';
import type { PlayerIntent } from '../services/input';
import type { TypeSafeEventBus } from './events';
import type { Settings } from './settings/settings';
import type { Vec3 } from '../types/common';
import { wrapX } from './lane';

// The 2D scene lives in a fixed logical space (units, not screen pixels). Lane units match it one to one.
// The renderer fits it to any viewport, centered and undistorted.
export const SCENE_WIDTH_PX = 800;
export const SCENE_HEIGHT_PX = 600;
const SCENE_TRANSITION_DURATION = 1.0; // seconds
// Units per second across the lane. Placeholder knobs from the prototype.
export const SCENE_SPEED = 230;
// Into depth is slower than across, as in most beat-'em-ups
export const SCENE_DEPTH_SPEED = 0.65;
// The widest floor sprite: the ring must be at least the game area plus this (scene spike, minimum ring length)
export const SCENE_SPRITE_SIZE = 32;
export const SCENE_BEZEL_COLOR: Readonly<Vec3> = { x: 0.15, y: 0.15, z: 0.15 };
export const SCENE_GAME_AREA_COLOR: Readonly<Vec3> = { x: 0, y: 0, z: 0 };

export type SceneFacing = 1 | -1; // +1 faces increasing x: a sign, because targeting and attacks will multiply by it

export interface Scene {
    id: SceneId;
    ring: number; // every x wraps at it
    depth: number; // z runs 0..depth
    spawn: Readonly<{ position: Readonly<Vec3>; facing: SceneFacing }>;
}

// Hard-coded until scenes load from data. Placeholder numbers: Clark places things later.
export const INVESTIGATION_ROOM: Readonly<Scene> = {
    id: 'debug_home.investigation_room',
    ring: 2400,
    depth: 200,
    spawn: { position: { x: 1200, y: 0, z: 100 }, facing: 1 },
};

// Every scene by id, so anything holding only a SceneId (RenderSystem, saves) can find its ring and depth
export const SCENES: Readonly<Record<SceneId, Readonly<Scene>>> = {
    'debug_home.investigation_room': INVESTIGATION_ROOM,
};

export class Scene2DSystem {
    public readonly scene: Readonly<Scene> = INVESTIGATION_ROOM;

    // Parameter properties: each becomes a private field, e.g. this.settings
    constructor(private eventBus: TypeSafeEventBus, private settings: Settings) {}

    public update(dt: number, gameState: GameState, intent: PlayerIntent): void {
        const discreteState = gameState.discrete;
        const interpolatedState = gameState.interpolated;

        // Entry is the Debug menu's (scene_2d_requested), interact only leaves
        if (intent.interact) this.exit(gameState);

        if (discreteState.gameMode === 'scene_2d' && discreteState.sceneIsTransitioning) {
            // Reduced motion: the whole transition in one tick
            const duration = this.settings.reducedMotion ? dt : SCENE_TRANSITION_DURATION;
            interpolatedState.sceneTransitionProgress += (dt * discreteState.sceneTransitionDirection) / duration;

            if (interpolatedState.sceneTransitionProgress >= 1.0) {
                interpolatedState.sceneTransitionProgress = 1.0;
                discreteState.sceneIsTransitioning = false;
            }
        }

        if (discreteState.gameMode !== 'scene_2d') return;
        this.walk(gameState, intent, dt);
    }

    // Along the ring and into depth, then facing
    private walk(gameState: GameState, intent: PlayerIntent, dt: number): void {
        const position = gameState.interpolated.scenePosition;
        const { x: moveX, y: moveY } = intent.move;
        const step = SCENE_SPEED * dt;
        const { ring, depth } = this.scene;

        position.x = wrapX(position.x + moveX * step, ring);
        // Up on the stick is away from you: towards the back, where z is 0
        position.z = Math.max(0, Math.min(depth, position.z - moveY * step * SCENE_DEPTH_SPEED));
        if (moveX !== 0) gameState.discrete.sceneFacing = moveX > 0 ? 1 : -1;
    }

    // Only from the open world, so never mid-instance
    public enter(gameState: GameState): void {
        const discreteState = gameState.discrete;
        const interpolatedState = gameState.interpolated;
        if (discreteState.gameMode !== 'world_3d') return;

        discreteState.savedCameraState = {
            position: { ...interpolatedState.cameraPosition },
            yaw: interpolatedState.cameraYaw,
            pitch: interpolatedState.cameraPitch,
        };
        const previousMode = discreteState.gameMode;
        discreteState.gameMode = 'scene_2d';

        this.publishModeChange(previousMode, 'scene_2d');

        discreteState.sceneIsTransitioning = true;
        discreteState.sceneTransitionDirection = 1;
        interpolatedState.sceneTransitionProgress = 0.0;

        // Every entry, or a second visit starts wherever the first one ended. Copied, so walking never moves the spawn.
        const { position, facing } = this.scene.spawn;
        const scenePosition = interpolatedState.scenePosition;
        scenePosition.x = position.x;
        scenePosition.y = position.y;
        scenePosition.z = position.z;
        discreteState.sceneFacing = facing;
        discreteState.sceneId = this.scene.id;
    }

    public exit(gameState: GameState): void {
        const discreteState = gameState.discrete;
        const interpolatedState = gameState.interpolated;
        if (discreteState.gameMode !== 'scene_2d') return;

        const previousMode = discreteState.gameMode;
        discreteState.gameMode = 'world_3d';
        this.publishModeChange(previousMode, 'world_3d');

        discreteState.sceneIsTransitioning = false;
        interpolatedState.sceneTransitionProgress = 0.0;
        discreteState.sceneId = null;

        if (discreteState.savedCameraState) {
            interpolatedState.cameraPosition = { ...discreteState.savedCameraState.position };
            interpolatedState.cameraYaw = discreteState.savedCameraState.yaw;
            interpolatedState.cameraPitch = discreteState.savedCameraState.pitch;
            discreteState.savedCameraState = null;
        }
    }

    private publishModeChange(previousMode: GameMode, currentMode: GameMode): void {
        if (previousMode === currentMode) return;

        this.eventBus.publish({
            type: 'game_mode_changed',
            previousMode,
            currentMode,
        });
    }
}
