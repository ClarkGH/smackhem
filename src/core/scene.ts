import type { GameMode, GameState, SceneId } from './gameState';
import type { PlayerIntent } from '../services/input';
import type { GameEvent, TypeSafeEventBus } from './events';
import type { ModeSystem } from './modeSystem';
import type { Settings } from './settings/settings';
import type { World } from './world';
import type { FlagId, Flags, Vec3 } from '../types/common';
import { YES_OPTION } from './interaction';
import {
    clearFlag, matchesFlags, setFlag, type FlagMatch,
} from './flags';
import { dx, wrapX } from './lane';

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

// Center and half-sizes, so overlap goes through dx and works across the seam
export interface LaneBox {
    center: Vec3; // y is the middle of its height
    half: Vec3;
}

export type SceneAction = 'exit';

// What Interact does to an item while the state's match holds: flags, then the line, then the action.
// Every state needs a line or an action, or the press does nothing you can see.
export interface SceneInteractableState extends FlagMatch {
    line?: string;
    sets?: readonly FlagId[];
    clears?: readonly FlagId[];
    action?: SceneAction;
}

// A thing or a person: anyone who only talks is an item with lines
export interface SceneInteractable {
    id: string;
    box: Readonly<LaneBox>;
    shownWhen?: Readonly<FlagMatch>; // missing means always. Hidden: not drawn, not solid, not targetable
    states: readonly Readonly<SceneInteractableState>[]; // first match wins; the last is an empty match, so Interact always does something
}

export interface BackdropBlock {
    x: number; // left edge, along its layer's own ring
    width: number;
    height: number; // up from the lane's back edge
}

export interface BackdropLayer {
    scroll: number; // 1 keeps pace with the floor, smaller is further away. Above 0, or it has no ring to repeat on
    color: Readonly<Vec3>;
    blocks: readonly Readonly<BackdropBlock>[];
}

export interface SceneLight {
    lean: number; // how far shadows slide sideways per unit toward the front: + right, - left, 0 straight
    length: number; // shadow length per unit of the body's height
}

export interface Scene {
    id: SceneId;
    ring: number; // every x wraps at it
    depth: number; // z runs 0..depth
    spawn: Readonly<{ position: Readonly<Vec3>; facing: SceneFacing }>;
    interactables: readonly Readonly<SceneInteractable>[];
    backdrop: readonly Readonly<BackdropLayer>[]; // far to near
    light: Readonly<SceneLight>;
}

// Hard-coded until scenes load from data. Placeholder numbers: Clark places things later.
export const INVESTIGATION_ROOM: Readonly<Scene> = {
    id: 'debug_home.investigation_room',
    ring: 2400,
    depth: 200,
    spawn: { position: { x: 1200, y: 0, z: 100 }, facing: 1 },
    interactables: [
        {
            id: 'debug_home.key',
            box: { center: { x: 1500, y: 12, z: 100 }, half: { x: 12, y: 12, z: 12 } },
            // Not only has_key: using the key clears it, and the key mustn't reappear
            shownWhen: { excludes: ['debug_home.has_key', 'debug_home.unlocked'] },
            states: [{ line: 'Got the key', sets: ['debug_home.has_key'] }],
        },
        {
            id: 'debug_home.locked_door',
            box: { center: { x: 900, y: 48, z: 20 }, half: { x: 24, y: 48, z: 20 } },
            states: [
                { requires: ['debug_home.unlocked'], action: 'exit' },
                {
                    requires: ['debug_home.has_key'], line: 'It opens', sets: ['debug_home.unlocked'], clears: ['debug_home.has_key'],
                },
                { line: 'It\'s locked' },
            ],
        },
        {
            // On the seam, opposite the spawn: you reach them walking either way
            id: 'debug_home.resident',
            box: { center: { x: 0, y: 24, z: 70 }, half: { x: 16, y: 24, z: 8 } },
            states: [
                { requires: ['debug_home.unlocked'], line: 'PLACEHOLDER: the door is open' },
                { requires: ['debug_home.has_key'], line: 'PLACEHOLDER: you have the key' },
                { line: 'PLACEHOLDER: hello' },
            ],
        },
    ],
    backdrop: [
        {
            scroll: 0.25, // a ring of 600
            color: { x: 0.07, y: 0.07, z: 0.07 },
            blocks: [
                { x: 20, width: 90, height: 220 },
                { x: 170, width: 120, height: 160 },
                { x: 340, width: 70, height: 260 },
                { x: 460, width: 110, height: 190 },
            ],
        },
        {
            scroll: 0.5, // a ring of 1200
            color: { x: 0.14, y: 0.14, z: 0.14 },
            blocks: [
                { x: 60, width: 50, height: 120 },
                { x: 220, width: 90, height: 80 },
                { x: 430, width: 60, height: 150 },
                { x: 600, width: 110, height: 70 },
                { x: 820, width: 70, height: 130 },
                { x: 1010, width: 80, height: 100 },
            ],
        },
    ],
    light: { lean: 0.6, length: 0.8 },
};

// Every scene by id, so anything holding only a SceneId (RenderSystem, saves) can find its ring and depth
export const SCENES: Readonly<Record<SceneId, Readonly<Scene>>> = {
    'debug_home.investigation_room': INVESTIGATION_ROOM,
};

// Own keys only: "toString" is in every object
export const isSceneId = (id: unknown): id is SceneId => (
    typeof id === 'string' && Object.prototype.hasOwnProperty.call(SCENES, id)
);

// Drawing and collision both ask this, so the two can't disagree
export const isShown = (item: Readonly<SceneInteractable>, flags: Readonly<Flags>): boolean => (
    item.shownWhen === undefined || matchesFlags(flags, item.shownWhen)
);

// The first state whose match holds, or null when none does
export const findSceneState = (
    item: Readonly<SceneInteractable>,
    flags: Readonly<Flags>,
): Readonly<SceneInteractableState> | null => {
    const { states } = item;
    for (let i = 0; i < states.length; i += 1) {
        if (matchesFlags(flags, states[i])) return states[i];
    }
    return null;
};

// Your box around scenePosition: x and z are its middle, the feet its bottom.
// Placeholder: follows the sprite size, which isn't settled; z is how close you can stand in front of things.
// Nothing reads y until the jump (phase 3), which stands you on boxes.
export const SCENE_PLAYER_HALF: Readonly<Vec3> = { x: SCENE_SPRITE_SIZE / 2, y: SCENE_SPRITE_SIZE / 2, z: 8 };

// Would your box at (x, z) overlap a shown item's box? Along x through dx, so it works across the seam.
// Touching isn't overlapping. Height is ignored until the jump (phase 3).
export const blockedAt = (
    scene: Readonly<Scene>,
    flags: Readonly<Flags>,
    x: number,
    z: number,
): boolean => {
    const items = scene.interactables;
    for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        const { center, half } = item.box;
        if (isShown(item, flags)
            && Math.abs(dx(x, center.x, scene.ring)) < half.x + SCENE_PLAYER_HALF.x
            && Math.abs(z - center.z) < half.z + SCENE_PLAYER_HALF.z) {
            return true;
        }
    }
    return false;
};

// Placeholders from the prototype: how far past a target's near edge you reach,
// and how far off its depth you can stand (plus its half-depth, so a deep box is easy to reach)
export const SCENE_REACH = 45;
export const SCENE_LANE_TOLERANCE = 30;

// The nearest shown item in front of you and in your part of the lane, or null.
// In front: along x through dx times facing, from its center being up to half its width behind you,
// to its near edge being under SCENE_REACH ahead. Pure, so it tests without a loop.
export const findSceneTarget = (
    position: Readonly<Vec3>,
    facing: SceneFacing,
    scene: Readonly<Scene>,
    flags: Readonly<Flags>,
): Readonly<SceneInteractable> | null => {
    const items = scene.interactables;
    let best: Readonly<SceneInteractable> | null = null;
    let bestDistance = Infinity;
    for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        const { center, half } = item.box;
        const ahead = dx(center.x, position.x, scene.ring) * facing;
        const inFront = ahead > -half.x && ahead - half.x < SCENE_REACH;
        const inLane = Math.abs(position.z - center.z) < SCENE_LANE_TOLERANCE + half.z;
        if (inFront && inLane && isShown(item, flags) && Math.abs(ahead) < bestDistance) {
            best = item;
            bestDistance = Math.abs(ahead);
        }
    }
    return best;
};

// Stands in for you in a draw order; items are their index in scene.interactables
export const SCENE_ORDER_PLAYER = -1;

const depthOf = (entry: number, items: Scene['interactables'], playerZ: number): number => (
    entry === SCENE_ORDER_PLAYER ? playerZ : items[entry].box.center.z
);

// Back to front by z: shown items plus you. Ties put you in front.
// Refills out in place (M-1): a small insertion sort, no new array.
export const fillDrawOrder = (
    out: number[],
    scene: Readonly<Scene>,
    flags: Readonly<Flags>,
    playerZ: number,
): void => {
    const items = scene.interactables;
    // eslint-disable-next-line no-param-reassign
    out.length = 0;
    for (let i = 0; i < items.length; i += 1) {
        if (isShown(items[i], flags)) out.push(i);
    }
    out.push(SCENE_ORDER_PLAYER);

    // Insertion sort, stable. You were pushed last, so on a tie you stay after the item
    for (let i = 1; i < out.length; i += 1) {
        const entry = out[i];
        const z = depthOf(entry, items, playerZ);
        let j = i - 1;
        while (j >= 0 && depthOf(out[j], items, playerZ) > z) {
            // eslint-disable-next-line no-param-reassign
            out[j + 1] = out[j];
            j -= 1;
        }
        // eslint-disable-next-line no-param-reassign
        out[j + 1] = entry;
    }
};

export class Scene2DSystem implements ModeSystem {
    // Parameter properties: each becomes a private field, e.g. this.settings
    constructor(private eventBus: TypeSafeEventBus, private settings: Settings, private world: World) {}

    // Yes at an entrance asks for its scene. Any other answer, or an NPC, does nothing.
    public answer(event: Extract<GameEvent, { type: 'choice_made' }>): void {
        if (event.optionIndex !== YES_OPTION) return;
        const entrance = this.world.findEntrance(event.speakerId);
        if (entrance) this.eventBus.publish({ type: 'scene_2d_requested', sceneId: entrance.sceneId });
    }

    public update(dt: number, gameState: GameState, intent: PlayerIntent): void {
        const discreteState = gameState.discrete;
        const interpolatedState = gameState.interpolated;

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

        // After walking, so the target is where you ended up, facing your new way
        const { sceneId } = discreteState;
        if (!sceneId) return;
        const target = findSceneTarget(interpolatedState.scenePosition, discreteState.sceneFacing, SCENES[sceneId], discreteState.flags);
        discreteState.interactTarget = target ? target.id : null;
        if (intent.interact && target) this.interact(gameState, target);
    }

    // Runs the item's matching state. Effects land on the press, as the bubble opens, so the key vanishes behind its own line
    private interact(gameState: GameState, item: Readonly<SceneInteractable>): void {
        const discreteState = gameState.discrete;
        const { flags } = discreteState;
        const state = findSceneState(item, flags);
        if (!state) return;
        const {
            line, sets, clears, action,
        } = state;
        if (clears) {
            for (let i = 0; i < clears.length; i += 1) clearFlag(flags, clears[i]);
        }
        if (sets) {
            for (let i = 0; i < sets.length; i += 1) setFlag(flags, sets[i]);
        }
        if (line !== undefined) discreteState.activeSpeech = { speakerId: item.id, line, choice: null };
        if (action === 'exit') this.exit(gameState);
    }

    // Along the ring and into depth, then facing
    private walk(gameState: GameState, intent: PlayerIntent, dt: number): void {
        const position = gameState.interpolated.scenePosition;
        const { x: moveX, y: moveY } = intent.move;
        const step = SCENE_SPEED * dt;
        const { flags, sceneId } = gameState.discrete;
        if (!sceneId) return;
        const scene = SCENES[sceneId];

        // One axis at a time, so you slide along a box. Already inside one, you're free to walk out.
        const inside = blockedAt(scene, flags, position.x, position.z);
        const nextX = wrapX(position.x + moveX * step, scene.ring);
        if (inside || !blockedAt(scene, flags, nextX, position.z)) position.x = nextX;
        // Up on the stick is away from you: towards the back, where z is 0
        const nextZ = Math.max(0, Math.min(scene.depth, position.z - moveY * step * SCENE_DEPTH_SPEED));
        if (inside || !blockedAt(scene, flags, position.x, nextZ)) position.z = nextZ;
        if (moveX !== 0) gameState.discrete.sceneFacing = moveX > 0 ? 1 : -1;
    }

    // Only from the open world, so never mid-instance
    public enter(gameState: GameState, sceneId: SceneId): void {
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
        const scene = SCENES[sceneId];
        const { position, facing } = scene.spawn;
        const scenePosition = interpolatedState.scenePosition;
        scenePosition.x = position.x;
        scenePosition.y = position.y;
        scenePosition.z = position.z;
        discreteState.sceneFacing = facing;
        discreteState.sceneId = scene.id;
        // The world's last tick picked its own, usually the entrance
        discreteState.interactTarget = null;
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
        // Shared with the 3D world, which doesn't pick its own until the next tick
        discreteState.interactTarget = null;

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
