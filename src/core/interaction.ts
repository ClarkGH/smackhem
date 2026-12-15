import type { GameState } from './gameState';
import type { PlayerIntent } from '../services/input';
import type { Vec3 } from '../types/common';
import type { AABB } from './math/aabb';
import type { World } from './world';
import { flatForwardInto, PLAYER_RADIUS } from './camera';

// How close, across the floor, the interactor has to be to an interactable's edge (not its center)
export const INTERACT_RANGE = 2.0;

// The answers to any yes/no question. One shared array, never copied per conversation (M-1).
// The refusal is last, so Back can always pick it (see ConversationSystem).
export const YES_NO_OPTIONS: readonly string[] = ['Yes', 'No'];

// Yes's index in YES_NO_OPTIONS
export const YES_OPTION = 0;

// How far off straight ahead an NPC can be and still be talked to (45 degrees)
const INTERACT_FACING_COS = Math.cos(Math.PI / 4);

// How close, across the floor, the interactor's center has to be to a touch NPC's box to be touching it.
// Collision stops the player PLAYER_RADIUS from a box, so this is a little more than that.
export const CONTACT_RANGE = PLAYER_RADIUS + 0.1;

// Distance across the floor from a point to a box, 0 inside it. Height is ignored, like reach.
const flatDistanceToBox = (point: Vec3, box: AABB): number => {
    const dx = Math.max(box.min.x - point.x, 0, point.x - box.max.x);
    const dz = Math.max(box.min.z - point.z, 0, point.z - box.max.z);
    return Math.sqrt(dx * dx + dz * dz);
};

// Whoever is doing the talking: the first-person camera in the world, the circle in the instance.
// Each mode's system passes its own. facing is a yaw, or null to reach all the way round.
export interface Interactor {
    position: Vec3;
    facing: number | null;
    canEnterScenes: boolean; // true for the world's camera, false for the instance's circle
}

// Anything that can be aimed at: an NPC or an entrance
export interface Interactable {
    id: string;
    position: Vec3;
    size: number;
}

const flatDistance = (candidate: Readonly<Interactable>, interactor: Readonly<Interactor>): number => {
    const dx = candidate.position.x - interactor.position.x;
    const dz = candidate.position.z - interactor.position.z;
    return Math.sqrt(dx * dx + dz * dz);
};

// Reach and nearness go by the edge, so a big candidate is reachable from where it looks reachable
const edgeDistance = (candidate: Readonly<Interactable>, interactor: Readonly<Interactor>): number => (
    flatDistance(candidate, interactor) - candidate.size / 2
);

export default class InteractionSystem {
    private readonly forward: Vec3 = { x: 0, y: 0, z: -1 };

    // The touch NPC the interactor was against last time, so a fight starts on stepping into contact,
    // not on standing there: after running away you're still against it, and that mustn't start it again
    private touchingId: string | null = null;

    // onTouched is a direct call, not an event: an event would start the fight a tick later
    constructor(private world: World, private onTouched: (npcId: string) => void) {}

    // A new run hasn't touched anyone yet
    public reset(): void {
        this.touchingId = null;
    }

    // The id of a touch NPC (startsFightOn 'touch') the interactor has just come into contact with, or null.
    // Only the step in counts.
    private findNewContact(interactor: Readonly<Interactor>): string | null {
        const npcs = this.world.getVisibleNpcs();
        let touching: string | null = null;
        for (let i = 0; i < npcs.length && touching === null; i += 1) {
            if (npcs[i].startsFightOn === 'touch' && flatDistanceToBox(interactor.position, npcs[i].collisionAABB) <= CONTACT_RANGE) {
                touching = npcs[i].id;
            }
        }
        const isNew = touching !== null && touching !== this.touchingId;
        this.touchingId = touching;
        return isNew ? touching : null;
    }

    /**
     * Every exploring tick with no conversation open (ConversationSystem closes them), after the interactor
     * has moved. The target is what the prompt shows and what Interact reaches, so the two can't disagree.
     */
    public update(gameState: GameState, intent: Readonly<PlayerIntent>, interactor: Readonly<Interactor>): void {
        const npc = this.findTarget(this.world.getVisibleNpcs(), interactor, INTERACT_RANGE);
        // Only as far as the NPC, so whichever is nearer wins
        const entranceRange = npc ? edgeDistance(npc, interactor) : INTERACT_RANGE;
        const entrance = interactor.canEnterScenes
            ? this.findTarget(this.world.getEntrances(), interactor, entranceRange)
            : null;
        gameState.discrete.interactTarget = (entrance ?? npc)?.id ?? null;

        if (intent.interact && entrance) {
            gameState.discrete.activeSpeech = {
                speakerId: entrance.id,
                line: entrance.line,
                choice: { options: YES_NO_OPTIONS, selected: YES_OPTION },
            };
            return;
        }

        if (intent.interact && npc) {
            // A hostile NPC's line ends in a question, opening on Yes
            const choice = npc.encounterId !== undefined ? { options: YES_NO_OPTIONS, selected: YES_OPTION } : null;
            gameState.discrete.activeSpeech = { speakerId: npc.id, line: npc.line, choice };
            // The conversation wins over a touch on the same tick
            return;
        }

        const touched = this.findNewContact(interactor);
        if (touched) this.onTouched(touched);
    }

    // The nearest candidate with its edge within range, and in front when the interactor has a facing.
    // Generic, so each kind of interactable gets back its own type.
    private findTarget<T extends Interactable>(candidates: readonly T[], interactor: Readonly<Interactor>, range: number): T | null {
        const forward = interactor.facing === null ? null : flatForwardInto(interactor.facing, this.forward);
        let nearest: T | null = null;
        let nearestEdge = range;

        for (let i = 0; i < candidates.length; i += 1) {
            // Across the floor, ignoring height
            const dx = candidates[i].position.x - interactor.position.x;
            const dz = candidates[i].position.z - interactor.position.z;
            const distance = flatDistance(candidates[i], interactor);
            const edge = edgeDistance(candidates[i], interactor);
            // Facing goes by the center. Standing on top of it counts as facing it.
            const inFront = forward === null || distance < 0.0001
                || (dx * forward.x + dz * forward.z) / distance >= INTERACT_FACING_COS;
            if (edge <= nearestEdge && inFront) {
                nearest = candidates[i];
                nearestEdge = edge;
            }
        }

        return nearest;
    }
}
