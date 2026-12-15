import type { PlayerIntent } from '../services/input';
import type { TypeSafeEventBus } from './events';
import type { GameState } from './gameState';

/**
 * What a press does while someone is talking. GameLoop runs it instead of the mode's system, so the world waits.
 * A plain line closes on Interact or Back.
 * A choice moves with up/down and closes once an option is picked: Interact picks the selected one,
 * Back picks the last (the refusal) whatever is selected. Either way, one press is one pick.
 */
export default class ConversationSystem {
    private readonly eventBus: TypeSafeEventBus;

    constructor(eventBus: TypeSafeEventBus) {
        this.eventBus = eventBus;
    }

    public update(gameState: GameState, intent: Readonly<PlayerIntent>): void {
        const discreteState = gameState.discrete;
        const speech = discreteState.activeSpeech;
        if (!speech) return;

        const { choice } = speech;
        if (!choice) {
            if (intent.interact || intent.back) discreteState.activeSpeech = null;
            return;
        }

        // Back wins over Interact on the same tick, as in the menus
        let picked = -1;
        if (intent.back) {
            picked = choice.options.length - 1;
        } else if (intent.interact) {
            picked = choice.selected;
        }
        if (picked >= 0) {
            discreteState.activeSpeech = null;
            // Listeners decide what an answer means, e.g. BattleSystem.answer starts a hostile NPC's fight
            this.eventBus.publish({ type: 'choice_made', speakerId: speech.speakerId, optionIndex: picked });
            return;
        }

        if (intent.navigate && intent.navigate.y !== 0) {
            // +1 is up, towards the start of the list. Wraps like the menus.
            const count = choice.options.length;
            const step = intent.navigate.y > 0 ? -1 : 1;
            // Writes shared state on purpose
            choice.selected = (choice.selected + step + count) % count;
        }
    }
}
