import { describe, it, expect } from 'vitest';
import type { EntranceJSON, NpcJSON } from '../chunkLoader';
import { setFlag } from '../flags';
import { INVESTIGATION_ROOM, SCENE_PLAYER_HALF } from '../scene';
import { createDebugSettings } from '../settings/debugSettings';
import { createScenario, type Scenario } from '../../testing/scenario';

const LINE = "Me NPC, me no do nuthin' yet.. but me look great!";

// The player starts at the origin looking down -z
const npcAt = (id: string, x: number, z: number): NpcJSON => ({
    id, sprite: 'lmao_idle_1', pos: [x, 0, z], size: 1, line: LINE,
});

const AHEAD = npcAt('ahead', 0, -1.5);

const withNpcs = (npcs: NpcJSON[]): Scenario => {
    const scenario = createScenario({ debugSettings: createDebugSettings() });
    scenario.addChunk({ npcs });
    return scenario;
};

describe('NPC speech - scenario (stub platform)', () => {
    it('says its line when you interact facing it', () => {
        const { gameState, speech, press } = withNpcs([AHEAD]);

        press({ interact: true });

        expect(gameState.discrete.activeSpeech).toMatchObject({ speakerId: 'ahead', line: LINE });
        expect(speech.lastView?.text).toBe(LINE);
        // Dead ahead, so centered across
        expect(speech.lastView?.x).toBeCloseTo(0.5, 3);
    });

    it('anchors the bubble over its head, not at its feet', () => {
        // Two units tall, so its head is above eye level (1.6) and lands above the middle of the screen
        const { speech, press } = withNpcs([{ ...AHEAD, size: 2 }]);

        press({ interact: true });

        expect(speech.lastView?.y).toBeLessThan(0.5);
    });

    it.each([
        // Pitch 1 leaves the NPC in front but below the screen, 1.5 tips it behind the camera
        { look: 'up', pitch: 1, edge: 1 },
        { look: 'nearly straight up', pitch: 1.5, edge: 1 },
        { look: 'nearly straight down', pitch: -1.5, edge: 0 },
    ])('keeps the bubble on screen while you look $look', ({ pitch, edge }) => {
        const {
            gameState, speech, press, tick,
        } = withNpcs([AHEAD]);
        gameState.interpolated.cameraPitch = pitch;
        tick();

        press({ interact: true });

        expect(gameState.discrete.activeSpeech?.speakerId).toBe('ahead');
        expect(speech.lastView?.x).toBeCloseTo(0.5, 3);
        expect(speech.lastView?.y).toBeCloseTo(edge, 6);
    });

    it('stays open until closed, however long it takes to read', () => {
        const {
            gameState, speech, press, tick,
        } = withNpcs([AHEAD]);
        press({ interact: true });

        tick(600);

        expect(gameState.discrete.activeSpeech).not.toBeNull();
        expect(speech.lastView?.text).toBe(LINE);
    });

    it('closes on Interact, and that press does not open it again', () => {
        const { gameState, speech, press } = withNpcs([AHEAD]);
        press({ interact: true });
        expect(gameState.discrete.activeSpeech).not.toBeNull();

        press({ interact: true });

        expect(gameState.discrete.activeSpeech).toBeNull();
        expect(speech.lastView).toBeNull();
    });

    it('tells the overlay to hide once, not every frame after', () => {
        const { speech, press, tick } = withNpcs([AHEAD]);
        press({ interact: true });
        press({ interact: true });
        expect(speech.lastView).toBeNull();
        const calls = speech.renderCount;

        tick(30);

        expect(speech.renderCount).toBe(calls);
    });

    it('closes on Back', () => {
        const { gameState, press } = withNpcs([AHEAD]);
        press({ interact: true });
        expect(gameState.discrete.activeSpeech).not.toBeNull();

        press({ back: true });

        expect(gameState.discrete.activeSpeech).toBeNull();
    });

    it('stops world time while talking, and starts it again after', () => {
        const { gameState, press, tick } = withNpcs([AHEAD]);
        press({ interact: true });
        const { timeOfDay } = gameState;
        const { simulationTime } = gameState.interpolated;

        tick(60);
        expect(gameState.timeOfDay).toBe(timeOfDay);
        expect(gameState.interpolated.simulationTime).toBe(simulationTime);

        // Closed, the clock moves again, so the check above isn't just a stuck clock
        press({ interact: true });
        tick(60);
        expect(gameState.timeOfDay).not.toBe(timeOfDay);
    });

    it('holds the player still while talking: no moving or looking', () => {
        const {
            gameState, input, press, tick,
        } = withNpcs([AHEAD]);
        press({ interact: true });
        const position = { ...gameState.interpolated.cameraPosition };
        const yaw = gameState.interpolated.cameraYaw;

        input.setIntent({ move: { x: 1, y: -1 }, lookRate: { yaw: 1, pitch: 1 } });
        tick(60);

        expect(gameState.interpolated.cameraPosition).toEqual(position);
        expect(gameState.interpolated.cameraYaw).toBe(yaw);
    });

    it('ignores the instance toggle while talking', () => {
        const { gameState, press } = withNpcs([AHEAD]);
        press({ interact: true });

        press({ pause: true });

        expect(gameState.discrete.gameMode).toBe('world_3d');
        expect(gameState.discrete.instanceIsOpen).toBe(false);
    });

    it('says nothing to an NPC behind you, or out of reach', () => {
        // far's edge is 2.5 away, past the reach of 2
        const { gameState, press } = withNpcs([npcAt('behind', 0, 1.5), npcAt('far', 0, -3)]);

        press({ interact: true });

        expect(gameState.discrete.activeSpeech).toBeNull();
    });

    it('reaches a big NPC by its edge, not its center', () => {
        // Center 3 away: size 3 puts the edge at 1.5, in reach. Size 1 puts it at 2.5, out of reach.
        const big = withNpcs([{ ...npcAt('big', 0, -3), size: 3 }]);
        const small = withNpcs([npcAt('small', 0, -3)]);

        big.press({ interact: true });
        small.press({ interact: true });

        expect(big.gameState.discrete.activeSpeech?.speakerId).toBe('big');
        expect(small.gameState.discrete.activeSpeech).toBeNull();
    });

    it('picks the nearer edge, so a big NPC can win over a smaller, closer-centered one', () => {
        // Centers: big 2.5 away (edge 1.0), small 1.9 away (edge 1.4)
        const { gameState, press } = withNpcs([{ ...npcAt('big', 0.4, -2.5), size: 3 }, npcAt('small', -0.3, -1.9)]);

        press({ interact: true });

        expect(gameState.discrete.activeSpeech?.speakerId).toBe('big');
    });

    it('talks to the nearer of two NPCs', () => {
        const { gameState, press } = withNpcs([npcAt('further', 0, -1.9), npcAt('nearer', 0.3, -1.2)]);

        press({ interact: true });

        expect(gameState.discrete.activeSpeech?.speakerId).toBe('nearer');
    });

    it('hides over the pause menu, and is still open on resume', () => {
        const {
            gameState, speech, press, click, tick,
        } = withNpcs([AHEAD]);
        press({ interact: true });
        expect(speech.lastView).not.toBeNull();

        press({ menu: true });
        tick(30);
        expect(speech.lastView).toBeNull();

        click('Resume');
        expect(gameState.discrete.activeSpeech).not.toBeNull();
        expect(speech.lastView?.text).toBe(LINE);
    });

    it('follows the menu text size, also when it changes in the middle of a conversation', () => {
        const {
            settings, speech, overlay, press, click,
        } = withNpcs([AHEAD]);
        press({ interact: true });
        expect(speech.lastView?.textScale).toBe(1);

        press({ menu: true });
        click('Settings');
        click('Accessibility');
        const index = overlay.lastView?.items.findIndex((item) => item.label === 'Menu Text Size') ?? -1;
        press({ menuPointer: { index, clicked: false, step: 1 } });
        expect(settings.menuTextScale).toBe(1.5);
        press({ menu: true });

        expect(speech.lastView?.textScale).toBe(1.5);
    });

    it('leaves through the scene\'s door without starting to talk', () => {
        const {
            gameState: { discrete, interpolated }, press, tick, enterScene,
        } = withNpcs([AHEAD]);
        enterScene();
        setFlag(discrete.flags, 'debug_home.unlocked');
        const door = INVESTIGATION_ROOM.interactables.find((item) => item.id === 'debug_home.locked_door')!.box;
        interpolated.scenePosition.x = door.center.x;
        interpolated.scenePosition.z = door.center.z + door.half.z + SCENE_PLAYER_HALF.z;
        tick();
        expect(discrete.interactTarget).toBe('debug_home.locked_door');

        press({ interact: true });
        expect(discrete.gameMode).toBe('world_3d');
        expect(discrete.activeSpeech).toBeNull();

        // The NPC was in reach all along: a press of its own does talk
        press({ interact: true });
        expect(discrete.activeSpeech?.speakerId).toBe('ahead');
    });
});

describe('NPC speech in the instance - scenario (stub platform)', () => {
    // The instance opens with the circle 3 units ahead of the camera, at (0, -3), and the camera stays put
    const openInstance = (scenario: Scenario): void => {
        scenario.press({ pause: true });
        scenario.tick(120);
        expect(scenario.gameState.discrete.instanceIsActive).toBe(true);
    };

    it('lets the circle talk to an NPC beside it, whichever way it faces', () => {
        // Beside the circle, and out of the camera's reach, so only the circle can be talking
        const scenario = withNpcs([npcAt('beside', 1.5, -3)]);
        openInstance(scenario);

        scenario.press({ interact: true });

        expect(scenario.gameState.discrete.activeSpeech?.speakerId).toBe('beside');
        expect(scenario.speech.lastView?.text).toBe(LINE);
    });

    it('does nothing while the instance is still opening', () => {
        const scenario = withNpcs([npcAt('beside', 1.5, -3)]);
        scenario.press({ pause: true });
        scenario.tick(5);
        expect(scenario.gameState.discrete.instanceIsTransitioning).toBe(true);

        scenario.press({ interact: true });

        expect(scenario.gameState.discrete.activeSpeech).toBeNull();
    });

    // The camera stays at the origin looking down -z, so +x is the right of the screen
    it.each([
        ['right', 1.5, 2, 1],
        ['left', -1.5, 2, 0],
        // Level with the camera: neither in front nor behind
        ['right, exactly beside the camera', 1.5, 0, 1],
        ['left, exactly beside the camera', -1.5, 0, 0],
    ])('pins the bubble to the side an off-screen speaker is on: %s', (_side, x, z, edge) => {
        const scenario = withNpcs([npcAt('offscreen', x, z)]);
        openInstance(scenario);
        const { instanceCharacterPosition } = scenario.gameState.interpolated;
        instanceCharacterPosition.x = 0;
        instanceCharacterPosition.z = z;
        scenario.tick();

        scenario.press({ interact: true });

        expect(scenario.gameState.discrete.activeSpeech?.speakerId).toBe('offscreen');
        expect(scenario.speech.lastView?.x).toBeCloseTo(edge, 6);
        expect(scenario.speech.lastView?.y).toBeGreaterThanOrEqual(0);
        expect(scenario.speech.lastView?.y).toBeLessThanOrEqual(1);
    });

    it('pins the bubble to the bottom when the speaker is straight behind the camera', () => {
        const scenario = withNpcs([npcAt('behind', 0, 3)]);
        openInstance(scenario);
        // Walk the circle back past the camera, until the NPC stops it
        scenario.input.setIntent({ move: { x: 0, y: -1 } });
        scenario.tick(60);
        scenario.input.reset();
        expect(scenario.gameState.interpolated.instanceCharacterPosition.z).toBeGreaterThan(0);

        scenario.press({ interact: true });

        expect(scenario.gameState.discrete.activeSpeech?.speakerId).toBe('behind');
        // Its head is below eye level, so down is the way to it
        expect(scenario.speech.lastView?.x).toBeCloseTo(0.5, 3);
        expect(scenario.speech.lastView?.y).toBeCloseTo(1, 6);
    });
});

describe('entrances - scenario (stub platform)', () => {
    const entranceAt = (x: number, z: number): EntranceJSON => ({
        id: 'door', pos: [x, 0, z], size: 1, line: 'Go in?', sceneId: 'debug_home.investigation_room',
    });

    const withEntrance = (entrance: EntranceJSON, npcs: NpcJSON[] = []): Scenario => {
        const scenario = createScenario();
        scenario.addChunk({ entrances: [entrance], npcs });
        return scenario;
    };

    it('shows the prompt, then asks yes or no, opening on Yes', () => {
        const {
            gameState, prompt, speech, press, tick,
        } = withEntrance(entranceAt(0, -1.5));
        tick();
        expect(gameState.discrete.interactTarget).toBe('door');
        expect(prompt.lastView?.x).toBeCloseTo(0.5, 3);

        press({ interact: true });

        expect(gameState.discrete.activeSpeech).toEqual({
            speakerId: 'door', line: 'Go in?', choice: { options: ['Yes', 'No'], selected: 0 },
        });
        expect(speech.lastView?.text).toBe('Go in?');
        expect(speech.lastView?.x).toBeCloseTo(0.5, 3);
    });

    it('closes on No and leaves you in the world, ready to ask again', () => {
        const { gameState: { discrete }, press, tick } = withEntrance(entranceAt(0, -1.5));
        press({ interact: true });
        press({ back: true });
        tick(5);

        expect(discrete.activeSpeech).toBeNull();
        expect(discrete.gameMode).toBe('world_3d');

        press({ interact: true });
        expect(discrete.activeSpeech?.speakerId).toBe('door');
    });

    it.each([
        ['behind you', 0, 1.5],
        ['out of reach', 0, -3],
    ])('ignores one %s', (_where, x, z) => {
        const { gameState, press } = withEntrance(entranceAt(x, z));

        press({ interact: true });

        expect(gameState.discrete.interactTarget).toBeNull();
        expect(gameState.discrete.activeSpeech).toBeNull();
    });

    it.each([
        ['the entrance', 'door', -1.2, -1.9],
        ['the NPC', 'npc', -1.9, -1.2],
    ])('picks %s when it\'s the nearer of the two', (_what, expected, entranceZ, npcZ) => {
        const { gameState, press } = withEntrance(entranceAt(0.2, entranceZ), [npcAt('npc', -0.2, npcZ)]);

        press({ interact: true });

        expect(gameState.discrete.activeSpeech?.speakerId).toBe(expected);
    });

    it('can\'t be reached from the instance, where an NPC further off still can', () => {
        // The circle opens at (0, -3), right beside the entrance
        const scenario = withEntrance(entranceAt(-1, -3), [npcAt('npc', 2, -3)]);
        scenario.press({ pause: true });
        scenario.tick(120);
        expect(scenario.gameState.discrete.instanceIsActive).toBe(true);
        expect(scenario.gameState.discrete.interactTarget).toBe('npc');

        scenario.press({ interact: true });

        expect(scenario.gameState.discrete.activeSpeech?.speakerId).toBe('npc');
    });
});

describe('interact prompt - scenario (stub platform)', () => {
    it('follows the menu text size', () => {
        const { settings, prompt, tick } = withNpcs([AHEAD]);
        tick();
        expect(prompt.lastView?.textScale).toBe(1);

        settings.menuTextScale = 2;
        tick();

        expect(prompt.lastView?.textScale).toBe(2);
    });

    it('shows over the NPC Interact would reach', () => {
        const { gameState, prompt, tick } = withNpcs([AHEAD]);

        tick();

        expect(gameState.discrete.interactTarget).toBe('ahead');
        expect(prompt.lastView?.x).toBeCloseTo(0.5, 3);
    });

    it('shows nothing when nothing is in reach and in front', () => {
        // far's edge is 2.5 away, past the reach of 2
        const { gameState, prompt, tick } = withNpcs([npcAt('behind', 0, 1.5), npcAt('far', 0, -3)]);

        tick();

        expect(gameState.discrete.interactTarget).toBeNull();
        expect(prompt.lastView).toBeNull();
    });

    it('moves to the next NPC as you walk past the first', () => {
        const {
            gameState, input, tick,
        } = withNpcs([npcAt('first', -1.2, -1.5), npcAt('second', 0, -4)]);
        tick();
        expect(gameState.discrete.interactTarget).toBe('first');

        // 2.5 units on, the first is behind and the second is in reach
        input.setIntent({ move: { x: 0, y: 1 } });
        tick(15);
        input.reset();
        tick();

        expect(gameState.discrete.interactTarget).toBe('second');
    });

    it('hides while talking, and comes back once the conversation closes', () => {
        const {
            gameState, prompt, press, tick,
        } = withNpcs([AHEAD]);
        tick();
        expect(prompt.lastView).not.toBeNull();

        press({ interact: true });
        expect(gameState.discrete.activeSpeech).not.toBeNull();
        tick();
        expect(prompt.lastView).toBeNull();

        press({ interact: true });
        tick();
        expect(gameState.discrete.activeSpeech).toBeNull();
        expect(prompt.lastView).not.toBeNull();
    });

    it('is the same target Interact reaches, so the two never disagree', () => {
        const { gameState, press, tick } = withNpcs([npcAt('further', 0, -1.9), npcAt('nearer', 0.3, -1.2)]);
        tick();
        const shown = gameState.discrete.interactTarget;

        press({ interact: true });

        expect(shown).toBe('nearer');
        expect(gameState.discrete.activeSpeech?.speakerId).toBe(shown);
    });

    it('shows over the circle\'s target in the instance', () => {
        const scenario = withNpcs([npcAt('beside', 1.5, -3)]);
        scenario.press({ pause: true });
        scenario.tick(120);
        expect(scenario.gameState.discrete.instanceIsActive).toBe(true);

        expect(scenario.gameState.discrete.interactTarget).toBe('beside');
        expect(scenario.prompt.lastView).not.toBeNull();
    });
});
