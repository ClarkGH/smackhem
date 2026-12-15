// Where chunk files come from, and nothing else: the platform finds and reads them,
// core turns the text into a Chunk (data-formats.md). Text in, so this service needs no core types.
export interface ChunkSource {
    // The chunk's JSON text, or null when there's no chunk there.
    // Rejects when it can't tell or can't read it right now (offline, server trouble): core asks again later.
    fetchChunkJSON(_chunkX: number, _chunkZ: number): Promise<string | null>;
}
