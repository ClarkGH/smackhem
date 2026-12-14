import type { DebugView } from '../services/debugOverlay';
import type { Vec3 } from '../types/common';
import type { Camera } from './camera';
import type { GameState } from './gameState';
import { World } from './world';
import type EnvironmentSystem from './lighting/environment';

// DebugView's sections, writable here only: the overlay gets them read-only
interface WorldSection {
    cameraPosition: Vec3;
    yaw: number;
    pitch: number;
    currentChunk: { x: number; z: number; hasContent: boolean };
    timeOfDay: number;
    sunDirection: Vec3;
    shadowCaster: 'sun' | 'moon';
    shadowStrength: number;
}

interface InstanceSection {
    position: Vec3;
}

interface WritableView {
    level: 'stats' | 'full';
    side: 'left' | 'right';
    gameMode: string;
    stats: { frameMs: number; chunksLoaded: number };
    world: WorldSection | null;
    instance: InstanceSection | null;
}

/**
 * Builds the F3 overlay's view once and fills it in place every frame (M-1).
 * A section that doesn't apply is set to null; its object is kept for the next time it does.
 */
export default class DebugViewBuilder {
    private readonly worldSection: WorldSection = {
        cameraPosition: { x: 0, y: 0, z: 0 },
        yaw: 0,
        pitch: 0,
        currentChunk: { x: 0, z: 0, hasContent: false },
        timeOfDay: 0,
        sunDirection: { x: 0, y: 0, z: 0 },
        shadowCaster: 'sun',
        shadowStrength: 0,
    };

    private readonly instanceSection: InstanceSection = { position: { x: 0, y: 0, z: 0 } };

    private readonly view: WritableView = {
        level: 'full',
        side: 'left',
        gameMode: '',
        stats: { frameMs: 0, chunksLoaded: 0 },
        world: null,
        instance: null,
    };

    // The chunk ID is a new string, so it's only rebuilt when the camera crosses into another chunk.
    // NaN never equals a chunk index, so the first fill builds it.
    private chunkIdX = NaN;

    private chunkIdZ = NaN;

    private chunkId = '';

    public fill(
        gameState: GameState,
        camera: Readonly<Camera>,
        environment: Readonly<EnvironmentSystem>,
        world: World,
        frameSeconds: number,
        level: 'stats' | 'full',
        side: 'left' | 'right',
    ): Readonly<DebugView> {
        const { discrete } = gameState;
        const { view } = this;
        view.level = level;
        view.side = side;
        view.gameMode = discrete.gameMode;
        view.stats.frameMs = frameSeconds * 1000;
        view.stats.chunksLoaded = world.activeChunks.size;

        const full = level === 'full';
        const inInstance = full && discrete.gameMode === 'instance_3d';
        view.world = inInstance || (full && discrete.gameMode === 'world_3d')
            ? this.fillWorld(camera, environment, world)
            : null;

        if (inInstance) {
            const from = gameState.interpolated.instanceCharacterPosition;
            const to = this.instanceSection.position;
            to.x = from.x; to.y = from.y; to.z = from.z;
            view.instance = this.instanceSection;
        } else {
            view.instance = null;
        }
        return view;
    }

    private fillWorld(camera: Readonly<Camera>, environment: Readonly<EnvironmentSystem>, world: World): WorldSection {
        const section = this.worldSection;
        section.cameraPosition.x = camera.position.x;
        section.cameraPosition.y = camera.position.y;
        section.cameraPosition.z = camera.position.z;
        section.yaw = camera.yaw;
        section.pitch = camera.pitch;
        section.timeOfDay = environment.timeOfDay;
        const sun = environment.lightDirection;
        section.sunDirection.x = sun.x;
        section.sunDirection.y = sun.y;
        section.sunDirection.z = sun.z;
        section.shadowCaster = environment.shadowCaster;
        section.shadowStrength = environment.shadowStrength;

        const chunkX = World.getChunkIndex(camera.position.x);
        const chunkZ = World.getChunkIndex(camera.position.z);
        if (chunkX !== this.chunkIdX || chunkZ !== this.chunkIdZ) {
            this.chunkIdX = chunkX;
            this.chunkIdZ = chunkZ;
            this.chunkId = World.getChunkID(chunkX, chunkZ);
        }
        // Every frame, not only on crossing: the chunk can finish loading while the camera stands in it
        const chunk = section.currentChunk;
        chunk.x = chunkX;
        chunk.z = chunkZ;
        chunk.hasContent = world.activeChunks.get(this.chunkId)?.hasContent ?? false;
        return section;
    }
}
