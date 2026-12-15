import type { TypeSafeEventBus } from '../events';
import type { GameMode, GameState } from '../gameState';
import { dayPhaseAt, type DayPhase } from '../lighting/environment';
import { DAY_PHASE_CROSSFADE_SECONDS } from './modeAudio';

export interface MusicTrack {
    soundId: string;
    loop: boolean;
}

export const FIELD_MUSIC: MusicTrack = { soundId: 'music_field', loop: true };

// Stands in for FIELD_MUSIC at night, see musicFor
export const NIGHT_FIELD_MUSIC: MusicTrack = { soundId: 'music_field_night', loop: true };

export const SCENE_MUSIC: MusicTrack = { soundId: 'music_scene', loop: true };

export const BATTLE_MUSIC: MusicTrack = { soundId: 'music_battle', loop: true };

// Plays once and leaves silence after it
export const GAME_OVER_MUSIC: MusicTrack = { soundId: 'music_game_over', loop: false };

/**
 * What plays in each mode, null for silence. The same track in two modes carries on across the change,
 * so the instance keeps the field music going. The title screen is silent for now.
 */
export const MODE_MUSIC: Readonly<Record<GameMode, MusicTrack | null>> = {
    main_menu: null,
    world_3d: FIELD_MUSIC,
    instance_3d: FIELD_MUSIC,
    scene_2d: SCENE_MUSIC,
    battle_25djrpg: BATTLE_MUSIC,
    game_over: GAME_OVER_MUSIC,
};

// How long the old track fades out and the new one fades in, overlapping, in seconds
export const MUSIC_FADE_SECONDS = 1;

// The mode's track at this time of day. Only the field music has a night version.
const musicFor = (mode: GameMode, phase: DayPhase): MusicTrack | null => {
    const track = MODE_MUSIC[mode];
    return track === FIELD_MUSIC && phase === 'night' ? NIGHT_FIELD_MUSIC : track;
};

/**
 * Mode-driven music: one current track, crossfaded to the next whenever the mode or the time of day calls for another.
 * A stopped track is forgotten, so coming back to it starts it over (the field music after a fight or a 2D scene).
 * The pause menu isn't a mode change, so music keeps playing. Requests published here are handled on the next flush.
 */
export const subscribeModeMusic = (eventBus: TypeSafeEventBus, gameState: Readonly<GameState>): (() => void) => {
    // The track playing now, null for silence
    let current: MusicTrack | null = null;

    const changeTo = (next: MusicTrack | null, fadeSeconds: number): void => {
        if (next === current) return;
        if (current) {
            eventBus.publish({ type: 'stop_sound_requested', soundId: current.soundId, fadeOutSeconds: fadeSeconds });
        }
        if (next) {
            eventBus.publish({
                type: 'play_sound_requested',
                soundId: next.soundId,
                category: 'music',
                loop: next.loop,
                fadeInSeconds: fadeSeconds,
            });
        }
        current = next;
    };

    const unsubscribeMode = eventBus.subscribe('game_mode_changed', (event) => {
        changeTo(musicFor(event.currentMode, dayPhaseAt(gameState.timeOfDay)), MUSIC_FADE_SECONDS);
    });

    const unsubscribePhase = eventBus.subscribe('day_phase_changed', (event) => {
        changeTo(musicFor(gameState.discrete.gameMode, event.phase), DAY_PHASE_CROSSFADE_SECONDS);
    });

    return () => {
        unsubscribeMode();
        unsubscribePhase();
    };
};
