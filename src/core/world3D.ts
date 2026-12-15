import {
    PLAYER_HEIGHT,
    PLAYER_RADIUS,
    PLAYER_SPEED,
    flatForwardInto,
    flatRightInto,
    type Camera,
} from './camera';
import { resolveCollision, type CollisionContext } from './collision';
import type { TypeSafeEventBus } from './events';
import type { GameState } from './gameState';
import type InteractionSystem from './interaction';
import type { Interactor } from './interaction';
import type { World } from './world';
import { DAY_LENGTH_SECONDS, dayPhaseAt } from './lighting/environment';
import type { PlayerIntent } from '../services/input';
import type { Vec3 } from '../types/common';

// Just short of straight up or down, where yaw would flip
const PITCH_LIMIT = Math.PI / 2 - 0.01;

// This tick's look in radians, already scaled by sensitivity and invert
export interface LookDelta {
    yaw: number;
    pitch: number;
}

/**
 * Walking the 3D world: the day clock, look, movement and collision, then who the player talks to or touches.
 * GameLoop calls it only on ticks the world owns: not paused, fighting, talking, in the scene or the instance.
 */
export default class World3DSystem {
    private readonly camera: Camera;

    private readonly world: World;

    private readonly collisionContext: CollisionContext;

    private readonly eventBus: TypeSafeEventBus;

    // Filled in place every tick the player moves (M-1)
    private readonly moveForward: Vec3 = { x: 0, y: 0, z: -1 };

    private readonly moveRight: Vec3 = { x: 1, y: 0, z: 0 };

    private readonly proposedMovement: Vec3 = { x: 0, y: 0, z: 0 };

    private readonly playerInteractor: Interactor = { position: { x: 0, y: 0, z: 0 }, facing: 0 };

    private readonly interactionSystem: InteractionSystem;

    constructor(
        camera: Camera,
        world: World,
        collisionContext: CollisionContext,
        eventBus: TypeSafeEventBus,
        interactionSystem: InteractionSystem,
    ) {
        this.camera = camera;
        this.world = world;
        this.collisionContext = collisionContext;
        this.eventBus = eventBus;
        this.interactionSystem = interactionSystem;
    }

    // Camera from state. GameLoop calls it in world_3d before the instance check, so it runs through
    // the instance's transitions too, when Instance3DSystem writes the camera into state.
    public syncCamera(gameState: Readonly<GameState>): void {
        const { interpolated } = gameState;
        this.camera.position.x = interpolated.cameraPosition.x;
        this.camera.position.y = interpolated.cameraPosition.y;
        this.camera.position.z = interpolated.cameraPosition.z;
        this.camera.yaw = interpolated.cameraYaw;
        this.camera.pitch = interpolated.cameraPitch;
    }

    public update(dt: number, gameState: GameState, intent: Readonly<PlayerIntent>, look: Readonly<LookDelta>): void {
        const { interpolated } = gameState;
        const { camera } = this;

        interpolated.simulationTime += dt;
        // Wrapped, so it always means where in the day (0..1)
        const phaseBefore = dayPhaseAt(gameState.timeOfDay);
        gameState.timeOfDay = (gameState.timeOfDay + dt / DAY_LENGTH_SECONDS) % 1;
        const phase = dayPhaseAt(gameState.timeOfDay);
        if (phase !== phaseBefore) this.eventBus.publish({ type: 'day_phase_changed', phase });

        camera.yaw += look.yaw;
        camera.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, camera.pitch - look.pitch));
        interpolated.cameraYaw = camera.yaw;
        interpolated.cameraPitch = camera.pitch;

        const { x: moveX, y: moveY } = intent.move;
        if (moveX !== 0 || moveY !== 0) {
            // Along the floor whatever the pitch
            const forward = flatForwardInto(camera.yaw, this.moveForward);
            const right = flatRightInto(camera.yaw, this.moveRight);

            const { proposedMovement } = this;
            proposedMovement.x = (forward.x * moveY + right.x * moveX) * PLAYER_SPEED * dt;
            proposedMovement.y = 0;
            proposedMovement.z = (forward.z * moveY + right.z * moveX) * PLAYER_SPEED * dt;

            const resolved = resolveCollision(
                camera.position,
                proposedMovement,
                this.world.getCollidableAABBs(),
                PLAYER_HEIGHT,
                PLAYER_RADIUS,
                this.collisionContext,
            );

            camera.position.x += resolved.x;
            camera.position.z += resolved.z;
            camera.position.y = PLAYER_HEIGHT;

            interpolated.cameraPosition.x = camera.position.x;
            interpolated.cameraPosition.y = camera.position.y;
            interpolated.cameraPosition.z = camera.position.z;
        }
    }

    // Talking and touching, after update has moved the player. Apart from update because GameLoop skips it on a tick
    // that began in another mode: the press that left the scene mustn't also talk to an NPC.
    public interact(gameState: GameState, intent: Readonly<PlayerIntent>): void {
        const { camera, playerInteractor } = this;
        playerInteractor.position.x = camera.position.x;
        playerInteractor.position.y = camera.position.y;
        playerInteractor.position.z = camera.position.z;
        playerInteractor.facing = camera.yaw;
        this.interactionSystem.update(gameState, intent, playerInteractor);
    }
}
