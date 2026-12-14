import type { DebugView } from '../services/debugOverlay';
import type { Vec3 } from '../types/common';
import type { Camera } from './camera';
import type { GameState } from './gameState';
import { World } from './world';

// DebugView's sections, writable here only: the overlay gets them read-only
interface WorldSection {
    cameraPosition: Vec3;
    yaw: number;
    pitch: number;
    currentChunk: { x: number; z: number; hasContent: boolean };
    timeOfDay: number;
    sunDirection: Vec3;
}

interface InstanceSection {
    position: Vec3;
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
    };

    private readonly instanceSection: InstanceSection = { position: { x: 0, y: 0, z: 0 } };

    private readonly view: { gameMode: string; world: WorldSection | null; instance: InstanceSection | null } = {
        gameMode: '',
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
        sunDirection: Readonly<Vec3>,
        timeOfDay: number,
        world: World,
    ): Readonly<DebugView> {
        const { discrete } = gameState;
        const { view } = this;
        view.gameMode = discrete.gameMode;

        const inInstance = discrete.gameMode === 'instance_3d';
        view.world = inInstance || discrete.gameMode === 'world_3d'
            ? this.fillWorld(camera, sunDirection, timeOfDay, world)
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

    private fillWorld(camera: Readonly<Camera>, sunDirection: Readonly<Vec3>, timeOfDay: number, world: World): WorldSection {
        const section = this.worldSection;
        section.cameraPosition.x = camera.position.x;
        section.cameraPosition.y = camera.position.y;
        section.cameraPosition.z = camera.position.z;
        section.yaw = camera.yaw;
        section.pitch = camera.pitch;
        section.timeOfDay = timeOfDay;
        section.sunDirection.x = sunDirection.x;
        section.sunDirection.y = sunDirection.y;
        section.sunDirection.z = sunDirection.z;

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
