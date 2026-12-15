import {
    describe,
    it,
    expect,
    beforeEach,
} from 'vitest';
import ConversationSystem from './conversation';
import { TypeSafeEventBus, type GameEvent } from './events';
import { createGameState, type GameState } from './gameState';
import type { PlayerIntent, Step } from '../services/input';

const OPTIONS: readonly string[] = ['Stay', 'Think about it', 'Leave'];

const press = (presses: Partial<PlayerIntent> = {}): PlayerIntent => ({
    move: { x: 0, y: 0 }, look: { yaw: 0, pitch: 0 }, toggleCamera: false, interact: false, ...presses,
});

const step = (y: Step): PlayerIntent => press({ navigate: { x: 0, y } });

describe('ConversationSystem', () => {
    let gameState: GameState;
    let conversation: ConversationSystem;
    let eventBus: TypeSafeEventBus;
    let answers: GameEvent[];

    const say = (): void => {
        gameState.discrete.activeSpeech = { speakerId: 'npc', line: 'Hello', choice: null };
    };

    const ask = (selected = 0): void => {
        gameState.discrete.activeSpeech = { speakerId: 'npc', line: 'Well?', choice: { options: OPTIONS, selected } };
    };

    const update = (intent: PlayerIntent): void => {
        conversation.update(gameState, intent);
        eventBus.flush();
    };

    const selected = (): number | undefined => gameState.discrete.activeSpeech?.choice?.selected;

    beforeEach(() => {
        gameState = createGameState('world_3d');
        eventBus = new TypeSafeEventBus();
        conversation = new ConversationSystem(eventBus);
        answers = [];
        eventBus.subscribe('choice_made', (event) => { answers.push(event); });
    });

    it('does nothing when nobody is talking', () => {
        update(press({ interact: true, back: true }));

        expect(gameState.discrete.activeSpeech).toBeNull();
        expect(answers).toHaveLength(0);
    });

    it.each([{ interact: true }, { back: true }])('closes a plain line on %o, with no answer', (presses) => {
        say();
        update(press());
        expect(gameState.discrete.activeSpeech).not.toBeNull();

        update(press(presses));

        expect(gameState.discrete.activeSpeech).toBeNull();
        expect(answers).toHaveLength(0);
    });

    it('answers with the selected option on Interact', () => {
        ask(1);

        update(press({ interact: true }));

        expect(gameState.discrete.activeSpeech).toBeNull();
        expect(answers).toEqual([{ type: 'choice_made', speakerId: 'npc', optionIndex: 1 }]);
    });

    it('answers with the last option on Back, even with Interact on the same tick', () => {
        ask(0);

        update(press({ interact: true, back: true }));

        expect(answers).toEqual([{ type: 'choice_made', speakerId: 'npc', optionIndex: 2 }]);
    });

    it('moves down and up the list, wrapping at both ends', () => {
        ask(0);

        const down = [1, 2, 0].map(() => { update(step(-1)); return selected(); });
        const up = [2, 1, 0].map(() => { update(step(1)); return selected(); });

        expect(down).toEqual([1, 2, 0]);
        expect(up).toEqual([2, 1, 0]);
        expect(answers).toHaveLength(0);
    });

    it('answers with what was selected when a step lands on the same tick', () => {
        ask(1);

        update(press({ interact: true, navigate: { x: 0, y: -1 } }));

        expect(answers).toEqual([{ type: 'choice_made', speakerId: 'npc', optionIndex: 1 }]);
    });
});
