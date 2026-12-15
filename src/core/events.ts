import { GameMode, SceneId } from './gameState';
import { AudioCategory } from '../services/audio';
import type { EncounterId } from './combat';
import type { DayPhase } from './lighting/environment';

export type GameEvent =
    | {
        type: 'game_mode_changed';
        previousMode: GameMode;
        currentMode: GameMode;
    }
    | {
        type: 'play_sound_requested';
        soundId: string;
        category: AudioCategory;
        loop?: boolean
        // Only for a new voice. A paused loop resumes as it was.
        fadeInSeconds?: number;
    }
    | {
        type: 'pause_sound_requested';
        soundId: string
    }
    | {
        type: 'scene_2d_requested';
        sceneId: SceneId;
    }
    | {
        // Published by World3DSystem on the tick the time of day crosses into another phase. Only world_3d moves time.
        type: 'day_phase_changed';
        phase: DayPhase;
    }
    | {
        type: 'stop_sound_requested';
        soundId: string
        fadeOutSeconds?: number;
    }
    | {
        // No payload, subscribers read the shared Settings
        type: 'settings_changed';
    }
    | {
        type: 'audio_bus_volume_changed';
        category: AudioCategory;
        volume: number;
    }
    | {
        type: 'quit_to_main_menu_requested';
    }
    | {
        type: 'choice_made';
        speakerId: string;
        optionIndex: number;
    }
    | {
        type: 'battle_requested';
        encounterId: EncounterId;
        npcId: string;
    }
    | {
        type: 'game_over_requested';
    };

type ExtractEvent<K extends GameEvent['type']> = Extract<GameEvent, { type: K }>;

export class TypeSafeEventBus {
    private listeners = new Map<string, Array<(event: any) => void>>();

    private incomingQueue: GameEvent[] = [];

    private processingQueue: GameEvent[] = [];

    public publish(event: GameEvent): void {
        this.incomingQueue.push(event);
    }

    public flush(): void {
        if (this.incomingQueue.length === 0) return;

        // The two queues swap places, so flushing allocates nothing (M-1).
        // Events published by a handler land in the other queue, for the next flush.
        const queue = this.incomingQueue;
        this.incomingQueue = this.processingQueue;
        this.processingQueue = queue;

        for (let i = 0; i < queue.length; i += 1) {
            const event = queue[i];
            const handlers = this.listeners.get(event.type);
            if (handlers) {
                for (let j = 0; j < handlers.length; j += 1) {
                    handlers[j](event);
                }
            }
        }

        queue.length = 0;
    }

    public subscribe<K extends GameEvent['type']>(
        type: K,
        handler: (event: ExtractEvent<K>) => void,
    ): () => void {
        if (!this.listeners.has(type)) {
            this.listeners.set(type, []);
        }

        const handlers = this.listeners.get(type)!;
        handlers.push(handler);

        return () => {
            const currentHandlers = this.listeners.get(type);
            if (!currentHandlers) return;

            this.listeners.set(
                type,
                currentHandlers.filter((h) => h !== handler),
            );
        };
    }
}
