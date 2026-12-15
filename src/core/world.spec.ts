import {
    describe, it, expect, vi,
} from 'vitest';
import {
    World, CHUNK_SIZE, type Chunk, type Entrance, type Npc,
} from './world';
import { createAABB, type AABB } from './math/aabb';

// A chunk at grid (x, z) with one box, and optionally one NPC and one entrance
const chunkAt = (x: number, z: number, options: { hasContent?: boolean; npc?: Npc; entrance?: Entrance } = {}): Chunk => {
    const cx = x * CHUNK_SIZE;
    const cz = z * CHUNK_SIZE;
    return {
        id: World.getChunkID(x, z),
        bounds: createAABB(
            { x: cx - CHUNK_SIZE / 2, y: -1, z: cz - CHUNK_SIZE / 2 },
            { x: cx + CHUNK_SIZE / 2, y: 5, z: cz + CHUNK_SIZE / 2 },
        ),
        collisionAABBs: [createAABB({ x: cx, y: 0, z: cz }, { x: cx + 1, y: 1, z: cz + 1 })],
        meshes: [{ mesh: { id: `mesh-${x},${z}` }, transform: { elements: new Float32Array(16) }, color: { x: 0, y: 0, z: 0 } }],
        hasContent: options.hasContent ?? true,
        npcs: options.npc ? [options.npc] : [],
        entrances: options.entrance ? [options.entrance] : [],
    };
};

const entranceAt = (id: string, x: number, z: number): Entrance => ({
    id,
    position: { x, y: 0, z },
    size: 1,
    line: 'Go in?',
    sceneId: 'debug_home.investigation_room',
});

const npcAt = (id: string, x: number, z: number): Npc => ({
    id,
    textureId: 'lmao_idle_1',
    position: { x, y: 0, z },
    size: 1,
    collisionAABB: createAABB({ x: x - 0.5, y: 0, z: z - 0.5 }, { x: x + 0.5, y: 1, z: z + 0.5 }),
    line: 'Hi',
    startsFightOn: 'talk',
});

// A wall standing on the line x = 5, between chunks (0, 0) and (1, 0)
const isWallBetweenZeroAndEast = (wall: AABB): boolean => wall.min.x < 5 && wall.max.x > 5 && wall.min.z >= -5 && wall.max.z <= 5;

describe('World', () => {
    describe('boundary walls', () => {
        it('walls in a lone chunk on all four sides', () => {
            const world = new World();
            world.addChunk(chunkAt(0, 0));

            expect(world.getBoundaryWallAABBs()).toHaveLength(4);
        });

        it('opens the shared side when a neighbor arrives, and closes it again when it leaves', () => {
            const world = new World();
            world.addChunk(chunkAt(0, 0));
            expect(world.getBoundaryWallAABBs().some(isWallBetweenZeroAndEast)).toBe(true);

            world.addChunk(chunkAt(1, 0));
            // Three each, none on the shared side
            expect(world.getBoundaryWallAABBs()).toHaveLength(6);
            expect(world.getBoundaryWallAABBs().some(isWallBetweenZeroAndEast)).toBe(false);

            world.removeChunk('1,0');
            expect(world.getBoundaryWallAABBs()).toHaveLength(4);
            expect(world.getBoundaryWallAABBs().some(isWallBetweenZeroAndEast)).toBe(true);
        });

        it('keeps the wall against a neighbor with no map data', () => {
            const world = new World();
            world.addChunk(chunkAt(0, 0));
            world.addChunk(chunkAt(1, 0, { hasContent: false }));

            expect(world.getBoundaryWallAABBs().some(isWallBetweenZeroAndEast)).toBe(true);
        });
    });

    describe('duplicate ids', () => {
        const warningsFor = (...chunks: Chunk[]): number => {
            // Cleared, since spying again in the same test hands back the same spy, old calls and all
            const warn = vi.spyOn(console, 'warn').mockClear().mockImplementation(() => {});
            const world = new World();
            chunks.forEach((chunk) => world.addChunk(chunk));
            return warn.mock.calls.filter(([message]) => String(message).startsWith('Duplicate')).length;
        };

        it('warns when an entrance shares an id with an NPC, in its own chunk or another', () => {
            const npc = npcAt('same', 1, 1);
            const entrance = entranceAt('same', 2, 2);

            expect(warningsFor(chunkAt(0, 0, { npc, entrance }))).toBe(1);
            expect(warningsFor(chunkAt(0, 0, { npc }), chunkAt(1, 0, { entrance }))).toBe(1);
        });

        it('warns when two NPCs in one chunk share an id', () => {
            const chunk = chunkAt(0, 0, { npc: npcAt('same', 1, 1) });
            chunk.npcs.push(npcAt('same', 2, 2));

            expect(warningsFor(chunk)).toBe(1);
        });

        it('warns when two entrances share an id', () => {
            const first = chunkAt(0, 0, { entrance: entranceAt('same', 1, 1) });
            const second = chunkAt(1, 0, { entrance: entranceAt('same', 11, 1) });

            expect(warningsFor(first, second)).toBe(1);
        });

        it('stays quiet for different ids, and for the same chunk loading again', () => {
            const chunk = chunkAt(0, 0, { npc: npcAt('npc', 1, 1), entrance: entranceAt('entrance', 2, 2) });

            expect(warningsFor(chunk, chunk)).toBe(0);
        });
    });

    describe('cached lists', () => {
        it('collides with chunk boxes, NPC boxes and walls', () => {
            const world = new World();
            const npc = npcAt('npc_lmao_1', 2, 2);
            const chunk = chunkAt(0, 0, { npc });
            chunk.collisionAABBs.push(npc.collisionAABB);
            world.addChunk(chunk);

            const collidable = world.getCollidableAABBs();

            expect(collidable).toContain(chunk.collisionAABBs[0]);
            expect(collidable).toContain(npc.collisionAABB);
            world.getBoundaryWallAABBs().forEach((wall) => expect(collidable).toContain(wall));
            expect(collidable).toHaveLength(2 + 4);
        });

        it('follows chunks in and out: meshes, NPCs and collision', () => {
            const world = new World();
            world.addChunk(chunkAt(0, 0, { npc: npcAt('a', 1, 1) }));
            world.addChunk(chunkAt(3, 3, { npc: npcAt('b', 31, 31) }));
            expect(world.getVisibleMeshes()).toHaveLength(2);
            expect(world.getVisibleNpcs().map((npc) => npc.id)).toEqual(['a', 'b']);

            world.removeChunk('3,3');

            expect(world.getVisibleMeshes()).toHaveLength(1);
            expect(world.getVisibleNpcs().map((npc) => npc.id)).toEqual(['a']);
            expect(world.findNpc('b')).toBeUndefined();
            expect(world.findNpc('a')?.id).toBe('a');
            // The lone chunk left: its box and its four walls
            expect(world.getCollidableAABBs()).toHaveLength(1 + 4);
        });

        it('follows entrances in and out with their chunks', () => {
            const world = new World();
            world.addChunk(chunkAt(0, 0, { entrance: entranceAt('a', 1, 1) }));
            world.addChunk(chunkAt(3, 3, { entrance: entranceAt('b', 31, 31) }));
            expect(world.getEntrances().map((entrance) => entrance.id)).toEqual(['a', 'b']);

            world.removeChunk('3,3');

            expect(world.getEntrances().map((entrance) => entrance.id)).toEqual(['a']);
            expect(world.findEntrance('b')).toBeUndefined();
            expect(world.findEntrance('a')?.id).toBe('a');
        });

        it('hands back the same arrays until a chunk changes, so play ticks rebuild nothing', () => {
            const world = new World();
            world.addChunk(chunkAt(0, 0));
            const collidable = world.getCollidableAABBs();
            const firstBox = collidable[0];

            expect(world.getCollidableAABBs()).toBe(collidable);
            expect(world.getCollidableAABBs()[0]).toBe(firstBox);
            expect(world.getVisibleMeshes()).toBe(world.getVisibleMeshes());
            expect(world.getBoundaryWallAABBs()).toBe(world.getBoundaryWallAABBs());
            expect(world.getEntrances()).toBe(world.getEntrances());
        });

        it('ignores removing a chunk that was never added', () => {
            const world = new World();
            world.addChunk(chunkAt(0, 0));

            world.removeChunk('9,9');

            expect(world.getCollidableAABBs()).toHaveLength(1 + 4);
        });
    });
});
