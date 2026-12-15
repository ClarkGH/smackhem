import type { GameState } from './gameState';
import type { World } from './world';
import type RenderSystem from './lighting/renderSystem';
import { SCENE_PROMPT_OFFSET, sceneBoxTop } from './lighting/renderSystem';
import { SCENES } from './scene';
import type { Settings } from './settings/settings';
import type { Vec3 } from '../types/common';
import type { SpeechOverlay, SpeechView } from '../services/speechOverlay';
import type { PromptOverlay, PromptView } from '../services/promptOverlay';

// How far above an NPC's head the bubble and prompt are anchored
export const OVERHEAD_OFFSET = 0.2;

// Any overlay that draws a view, and hides on null
interface ViewOverlay<V> {
    render(view: V | null): void;
}

// Sends the view every frame it's visible, and null only once when it stops being visible
class ShownOverlay<V> {
    private shown = false;

    constructor(private readonly overlay: ViewOverlay<V> | undefined) {}

    public update(view: V | null): void {
        if (!this.overlay) return;
        if (view) {
            this.overlay.render(view);
            this.shown = true;
        } else if (this.shown) {
            this.overlay.render(null);
            this.shown = false;
        }
    }
}

/**
 * The speech bubble and the interact prompt, placed each frame over an NPC's head, an entrance, or a scene item's box.
 * Runs after the frame is drawn, so they're placed with this frame's camera.
 */
export default class OverheadOverlays {
    // Filled in place every frame they show (M-1)
    private readonly speechView: SpeechView = {
        text: '', x: 0, y: 0, choice: null, textScale: 1,
    };

    // The view's own copy, so the overlay never holds GameState's object
    private readonly choiceView: { options: readonly string[]; selected: number } = { options: [], selected: 0 };

    private readonly promptView: PromptView = { x: 0, y: 0, textScale: 1 };

    private readonly head: Vec3 = { x: 0, y: 0, z: 0 };

    private readonly boxTop = { x: 0, y: 0 };

    private readonly speech: ShownOverlay<SpeechView>;

    private readonly prompt: ShownOverlay<PromptView>;

    constructor(
        private readonly world: World,
        private readonly renderSystem: RenderSystem,
        private readonly settings: Settings,
        speech?: SpeechOverlay,
        prompt?: PromptOverlay,
    ) {
        this.speech = new ShownOverlay(speech);
        this.prompt = new ShownOverlay(prompt);
    }

    public render(gameState: GameState): void {
        const { activeSpeech, interactTarget } = gameState.discrete;

        // The bubble over the speaker, the prompt over whatever Interact would reach right now
        let speechVisible = false;
        if (activeSpeech) {
            this.speechView.text = activeSpeech.line;
            this.speechView.textScale = this.settings.menuTextScale;
            const { choice } = activeSpeech;
            if (choice) {
                this.choiceView.options = choice.options;
                this.choiceView.selected = choice.selected;
            }
            this.speechView.choice = choice ? this.choiceView : null;
            speechVisible = this.projectOverHead(gameState, activeSpeech.speakerId, this.speechView, true);
        }
        this.speech.update(speechVisible ? this.speechView : null);

        this.promptView.textScale = this.settings.menuTextScale;
        const promptVisible = interactTarget !== null
            && this.projectOverHead(gameState, interactTarget, this.promptView, false);
        this.prompt.update(promptVisible ? this.promptView : null);
    }

    // Where over an NPC or entrance lands on screen, false when it can't be shown: menus, other modes, behind the camera.
    // Pinned, one out of view lands on the screen's edge: speech holds the player still, so it must be seen
    private projectOverHead(
        gameState: GameState,
        targetId: string,
        out: { x: number; y: number },
        pinned: boolean,
    ): boolean {
        const { gameMode, isPaused } = gameState.discrete;
        if (isPaused) return false;
        if (gameMode === 'scene_2d') return this.projectOverSceneItem(gameState, targetId, out);
        if (gameMode !== 'world_3d' && gameMode !== 'instance_3d') return false;
        const target = this.world.findNpc(targetId) ?? this.world.findEntrance(targetId);
        if (!target) return false;
        const { head } = this;
        head.x = target.position.x;
        head.y = target.position.y + target.size + OVERHEAD_OFFSET;
        head.z = target.position.z;
        return pinned ? this.renderSystem.pinToViewport(head, out) : this.renderSystem.projectToViewport(head, out);
    }

    private projectOverSceneItem(gameState: GameState, itemId: string, out: { x: number; y: number }): boolean {
        const { sceneId } = gameState.discrete;
        if (!sceneId) return false;
        const scene = SCENES[sceneId];
        for (let i = 0; i < scene.interactables.length; i += 1) {
            const item = scene.interactables[i];
            if (item.id === itemId) {
                const { boxTop } = this;
                sceneBoxTop(item.box, gameState.interpolated.scenePosition.x, scene.ring, boxTop);
                return this.renderSystem.projectSceneToViewport(boxTop.x, boxTop.y - SCENE_PROMPT_OFFSET, out);
            }
        }
        return false;
    }
}
