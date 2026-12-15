import type { ChunkSource } from '../../services/chunkSource';

/**
 * The web's ChunkSource: chunk JSON files fetched from the server.
 * Turning them into chunks, and what to do when one is missing, is core's ChunkLoader.
 */
export default class WebChunkSource implements ChunkSource {
    /**
     * Offset applied to chunk coordinates for filename generation.
     * Prevents negative coordinates in filenames (e.g., -1_0.json -> 9999_10000.json).
     * Supports world range from -10000 to +10000 chunks in each direction.
     */
    private static readonly CHUNK_COORD_OFFSET = 10000;

    private basePath: string;

    constructor(basePath: string = '/chunks/') {
        this.basePath = basePath;
    }

    /**
     * File path format: /chunks/{fileX}_{fileZ}.json
     * Where fileX = chunkX + CHUNK_COORD_OFFSET, fileZ = chunkZ + CHUNK_COORD_OFFSET
     * This ensures all filenames are non-negative (e.g., chunk -1,0 becomes file 9999_10000.json)
     */
    public async fetchChunkJSON(chunkX: number, chunkZ: number): Promise<string | null> {
        const fileX = chunkX + WebChunkSource.CHUNK_COORD_OFFSET;
        const fileZ = chunkZ + WebChunkSource.CHUNK_COORD_OFFSET;
        const path = `${this.basePath}${fileX}_${fileZ}.json`;

        // Pre-flight check: Does the file exist AND is it actually a JSON file?
        const check = await fetch(path, { method: 'HEAD' });
        if (!WebChunkSource.hasChunk(check, path)) return null;

        const response = await fetch(path);
        return WebChunkSource.hasChunk(response, path) ? response.text() : null;
    }

    // Throws when the answer says nothing about the file: a server error, or too many requests (429).
    // Other refusals mean it isn't there, 403 included, which some static hosts send for a missing file
    private static hasChunk(response: Response, path: string): boolean {
        if (response.status >= 500 || response.status === 429) {
            throw new Error(`${path} answered ${response.status}`);
        }
        const contentType = response.headers.get('content-type') || '';
        // If Vite serves an HTML 404 fallback page, the content-type will contain 'text/html'
        return response.ok && contentType.includes('application/json');
    }
}
