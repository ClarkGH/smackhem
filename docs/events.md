# Eventing and State

## Table of Contents

- [Introduction](#introduction)
- [Architectural Design](#architectural-design)
    - [How it runs today](#how-it-runs-today)
- [Proposed Implementation](#proposed-implementation)
    - [The Event Bus](#the-event-bus)
        - [Synchronous Events](#synchronous-events)
        - [Async and Multi-threaded Events](#async-and-multi-threaded-events)
        - [Double-buffered Queue](#double-buffered-queue)
        - [MPSC Queue](#mpsc-queue)
    - [Global State management](#global-state-management)
        - [Why events don't change state](#why-events-dont-change-state)
- [Event Reference](#event-reference)
    - [Mode and World Events](#mode-and-world-events)
    - [Audio Events](#audio-events)
    - [Menu Events](#menu-events)
    - [Battle Events](#battle-events)
    - [Settings Events](#settings-events)
- [Pitfalls to Avoid](#pitfalls-to-avoid)
- [Navigation](#navigation)

## Introduction

There is information that needs to be delivered between naive systems, and that's what our event bus does. We trigger an event, and the necessary information is delivered to all relevant systems.

We abstract the event bus as if it runs in c++/OpenGL, in typescript. From there we create the functional equivalent to webGL.

Audio, the biggest listener on the bus, has its own doc: **[Audio](audio.md)**.

## Architectural Design

Proposed flow

```mermaid
flowchart TB
    Start(["START FIXED TICK"]) --> MPSC

    MPSC["1. Read MPSC Ring Buffer<br/>Ingest async updates, memory<br/>wraparound checks — pushes<br/>into local frame's system states"] --> Poll

    Poll["2. Poll Input &amp; OS Events<br/>Fire double-buffered events"] --> Flush1

    Flush1["3. Engine::FlushEvents()<br/>Flip double-buffer: process input"] --> EdgeClear

    EdgeClear["[INJECTED]<br/>Clear single-press input edge-triggers"] --> Systems

    Systems["4. Execute Systems<br/>Audio, Gameplay Logic,<br/>Mixed 2D/3D Transforms<br/>— systems fire new internal<br/>events &amp; write output queues"] --> Flush2

    Flush2["5. Engine::FlushEvents()<br/>Flip double-buffer: process<br/>internal gameplay side-effects"] --> Signal

    Signal["[INJECTED]<br/>Signal worker threads /<br/>wake async audio &amp; net loops"] --> End

    End(["END FIXED TICK"]) --> Snapshot

    Snapshot["[INJECTED PRE-RENDER]<br/>Cache current transform snapshot<br/>for alpha interpolation"] --> Render

    Render["Render Step<br/>Variable DT / requestAnimationFrame<br/>Lerp(StateBuffer.Previous,<br/>StateBuffer.Current, Alpha)"]
```

### How it runs today

There's no MPSC queue yet, and the bus is flushed once at the end of every fixed tick, not twice per tick.

It's per tick, not per frame, so timing doesn't depend on the frame rate. A slow frame can run several ticks. With one flush after all of them, what the first tick published would be handled only after the second tick had already run on stale state: a fight started by contact on tick one would let tick two advance the world first. There's no extra flush after the loop either: that would handle the last tick's follow-ups a tick early. Anything published outside a tick (the instance toggle, platform callbacks) waits for the next tick's flush, and a frame that runs no tick flushes nothing.

```mermaid
sequenceDiagram
    participant F as frame() (game.ts)
    participant L as GameLoop.update
    participant B as EventBus
    participant R as GameLoop.render

    F->>F: clock.update(), input.update()
    F->>L: update(deltaTime)
    loop each FIXED_DT tick the frame owes
        L->>L: updateSimulation runs one: the pause menu, an open conversation, or the mode's system
        Note over L: systems publish, nothing is handled yet
        L->>B: flush()
        Note over B: handlers run now. What they publish waits for the next tick's flush.
    end
    F->>F: stream chunks if the player changed chunk or a retry is due
    F->>R: render()
```

So a chain of events moves one tick per link: a mode change is handled on one flush, and the sounds it asks for on the next. Scenario specs tick twice after a change before asserting on its audio.

What a tick publishes is handled before that frame renders. A lost fight publishes `game_over_requested` on the tick it ends, so the mode is already `game_over` when the frame draws (pinned in `scenarios/gameOver.spec.ts`).

## Proposed Implementation

### The Event Bus

There will be two ways we do eventing. Both Multi-Producer Single-Consumer (MPSC) chains and a Double-Buffered bus.

Not to be confused with web-based events, which are all asynchronous. With node engines, we have access to asynchronous javascript. While this may be useful for short term events, not every engine works like node or chromium. 

While we may consider and utilize asynchronous javascript, the consideration for multi-threading in c++ is a non-negotiable eventuality. Both a double-buffered event bus, and an additional MPSC event chain for async/multi-threading, will be useful for porting and learning.

```typescript
type Event = {
   type: 'game_mode_changed';
   previousMode: GameMode; // 'main_menu' | 'world_3d' | 'instance_3d' | 'scene_2d' | 'battle_25djrpg' | 'game_over'
   currentMode: GameMode;
}
```

Events will be explicitly typed. We'll subscribe listeners in the main logic, and will publish events in the game loop. Events will not affect state directly, subscribers will call event handlers per system as-required.

```typescript
interface EventBus {
    publish(event: Event): void;

    subscribe<K extends Event['type']>(
        type: K,
        handler: (event: ExtractEvent<K>) => void,
    ): () => void;
}
```

#### Synchronous Events

Synchronous double-buffered events allow for more predictability. Synchronous events will run per tick, which is currently set as `FIXED_DT` of a second (ticks per second). Simulation speed should not be directly tied into FPS. Synchronous events guarantee that every subscriber has received intended events which will allow for straight-forward debugging.

```javascript
const FIXED_DT = 1 / 60;
```

The typescript implementation will begin as synchronous until multi-threading becomes apparent. We would LIKE to avoid creating web-based service workers to imitate an actual c++ implementation. That would increase the breadth and scope of the project, and while service workers are incredibly useful for PWAs, we have no server. Sheerly imitating multi-threaded c++ isn't the goal, creating something port-forward is. Aside from the increased complexity, we're not facing the high-volume per millisecond calculations that would require several javascript threads.

The Event bus itself starts out synchronous and simple. Events should be both subscribable and unsubscribable.

```typescript
interface EventBus {
    publish(event: Event): void;

    subscribe<T extends Event>(
        type: T['type'],
        handler: (event: T) => void,
    ): () => void;
}
```

#### Async and Multi-threaded Events

Async and multi-threaded eventing is helpful with heavier lifts such as saving/loading, networking/snapshots, asset loading/streaming, and the audio engine.

Considerations for multi-threading will also be made when we decide to utilize async event triggers. Since we're running both 2D and 3D in C++, this will not be a small lift. Our multi-threaded Pub/Sub event bus is in consideration for becoming a mix of double-buffered and lock-free ring buffered (MPSC Queue).

#### Double-buffered Queue

Double-buffered event queues are primarily useful for single-threaded frame phases or simple batch job swaps. The initial complexity is low, and allows for dynamic vector resizing as well as array swapping. The is potential for 'high contention' across threads and will require a Mutex lock. It works well with highly variable payload sizes.

They rely on pointer swapping, are entirely deterministic, and can be sorted before execution. We can control nitty gritty render events and maximize cache performance manually.

Generic Double-buffered event queue with synchronous dispatch. The two queues swap places on each flush and are emptied in place, so flushing allocates nothing (M-1):

```typescript
export class TypeSafeEventBus implements EventBus {
    private listeners = new Map<string, Array<(event: any) => void>>();

    private incomingQueue: Event[] = [];

    private processingQueue: Event[] = [];

    publish(event: Event): void {
        this.incomingQueue.push(event);
    }

    flush(): void {
        if (this.incomingQueue.length === 0) return;

        // Events published by a handler land in the other queue, for the next flush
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

    subscribe<K extends Event['type']>(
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
```

The swap assumes no handler calls `flush()` itself. An inner flush would empty the queue the outer one is still walking.

#### MPSC Queue

The lock-free ring buffer, or MPSC queue, is useful for multi-threaded, high frequency, communication between workers and the main game loop. The initial complexity is high, it requires atomic operations and memory order fencing. We'd need to pre-allocate our memory. Benefit to the high complexity is that there would be no thread contention, since we'd be using lock-free pointers. Memory management can be painful, we might suffer from buffer overflow with a naive implementation, we'll need to watch that our consumers don't lag behind our producers.

These are non-blocking. Some systems will want to broadcast events without waiting on the main gameloop to recognize them. We don't need to worry about byte memory management, since we pre-allocate at startup. Our arrays and heaps won't need to dynamically resize or clear and pause the engine.

We can't easily sort pre-execution, we absolutely have to process them sequentially.

### Global State management

State is changing information which the engine utilizes to make determinations. Our pub / sub event service, system simulations, and global state complement one and another. State is authoritative simulation data. It is not responsible for broadcasting changes.

Systems may contain their own state. Accessing protected system data/state may change, but if state is not global, it is protected. Whether through events or public getters, protected state can be returned in different ways until patterns emerge. Trade-offs will be considered from there.

We have both state and a state buffer. True global state will live in the buffer. Cache will be computed from state, but never be stored or lerped independently.

The collision grid and world chunks are excluded from global state, purposefully. Since it's content and non-reliant on our simulated engine time, there's no benefit.

There's a current differentiation between discrete and interpolated state. Discrete state is directly copied. It's "true" state.

Interpolated state includes "in-between" values for other calculations/events that need to be free and unblocked. Per tick the interpolation may be running at 144 Hz vs a set 60Hz simulation speed. This allows for frame rates to be ran independently of the in-game engine.

```typescript
export interface State {
    interpolated: InterpolatedState;
    discrete: DiscreteState;
}
```

Initial implementation assumes game state will be updated per tick, rendering will handle Lerping separately. Constraints may be determined or elaborated as we progress.

```text
[ START FIXED TICK ]
   │
   ├── 1. Cache History ───> StateBuffer.Previous = StateBuffer.Current  (Zero-allocation pointer swap)
   │
   ├── 2. Simulate ────────> Run Systems ──> Mutates StateBuffer.Current
   │
[ END FIXED TICK ]
   │
   └── 3. Render Pass ─────> Lerp(StateBuffer.Previous, StateBuffer.Current, Alpha) ──> WebGL/OpenGl Draw
```

**Implemented so far: the camera.** Before each tick, `GameLoop` copies the camera's position, yaw and pitch. At render time it draws a blend of that copy and the current camera, with `alpha = accumulator / FIXED_DT` (how far the clock is into the next tick). That removes judder when the display refresh and the 60 Hz simulation don't line up: 144 Hz screens, or frames that run 0 or 2 ticks. The trade-off is that rendering trails the simulation by up to one tick (about 16 ms).

Not interpolated yet: the instance character and the 2D scene character. They move during short transitions, where it hasn't been noticeable. When loading a save teleports the camera, the blend should be skipped for that frame, or the first frame would draw a point halfway along the jump.

(Screen tearing, horizontal split lines, is a different problem. It comes from how the browser and the OS present frames, for example NVIDIA on X11, and the game can't fix it.)

**State that can change without an event.** Quitting to the main menu replaces the state's contents directly, and loading a save will too. A listener that needs a value at the moment it acts (modeAudio's bed for the time of day) reads it from `GameState` then, rather than remembering the last event that mentioned it. Whatever replaces state wholesale publishes `game_mode_changed` afterwards, so mode listeners rebuild from it.

#### Why events don't change state

An event like `game_mode_changed` is news: it says something already happened. The system making the change writes the state first, then publishes, and listeners only react.

An early version did it backward. Systems published `game_mode_changed`, and a listener in `GameLoop` wrote the new mode. That causes three problems:

- **The state is wrong until the flush.** The event says the mode changed, but anything that reads it before then still sees the old one.
- **Listener order starts to matter.** A listener that runs before the one writing the mode sees the old mode, and one that runs after it sees the new one.
- **It's hard to trace.** The code that decides on the change and the code that makes it are in different places.

Events ending in `_requested` are different: they ask instead of announce. `battle_requested` asks `BattleSystem` to start a fight, and `BattleSystem` can ignore it, for example when a fight is already running. If it does start one, it changes the mode itself and then publishes `game_mode_changed`.

When moving a write out of a listener, read the old value first (Pitfall 4 [below](#pitfalls-to-avoid)).

## Event Reference

Every event is one member of the `GameEvent` union in [events.ts](../src/core/events.ts).

### Mode and World Events

- `game_mode_changed { previousMode, currentMode }`: published by whatever switches the mode: the menu (New Game), the scene and instance systems, `BattleSystem`, and `GameLoop` (game over, quitting). Read the old mode before writing the new one (Pitfall 4). Audio's two mode listeners are in [audio.md](audio.md#mode-driven-audio).
- `scene_2d_requested { sceneId }`: published by `Scene2DSystem.answer` on Yes at an entrance, and by the pause menu's Debug screen. `GameLoop` enters the scene on the flush.
- `day_phase_changed { phase }`: published by `World3DSystem` on the tick the time of day crosses into another `DayPhase` (day from 06:00 to 19:00, night otherwise). Only the world tick moves time, so it's only ever published in `world_3d`. modeAudio crossfades the beds on it ([audio.md](audio.md#ambience-and-the-day-phase)), and modeMusic the field music ([audio.md](audio.md#music)).

### Audio Events

Requests, all handled by `AudioSystem`. What it does with each is in [audio.md](audio.md#audiosystem-one-voice-per-sound).

- `play_sound_requested { soundId, category, loop?, fadeInSeconds? }`
- `stop_sound_requested { soundId, fadeOutSeconds? }`
- `pause_sound_requested { soundId }`
- `audio_bus_volume_changed { category, volume }`: published by the Settings menu each time a volume steps, and by `createGame` once per bus at boot

### Menu Events

`quit_to_main_menu_requested` has no payload. The pause menu publishes it when Quit is confirmed, and `GameLoop` handles it by resetting to a fresh boot: game state, camera and menu, followed by `game_mode_changed` to `main_menu`. Pausing and resuming publish nothing; they only set `DiscreteState.isPaused`.

### Battle Events

Covered in full in [battle.md](battle.md).

- `choice_made { speakerId, optionIndex }`: published when a speech choice is picked. Back picks the last option. `BattleSystem.answer` listens, and Yes on a hostile NPC asks for its fight. `Scene2DSystem.answer` listens too, and Yes at an entrance asks for its scene. The choice system itself knows nothing about battles, so later event flags can listen too.
- `battle_requested { encounterId, npcId }`: every way into a fight ends here, whether talking or walking into the NPC. `BattleSystem.start` handles it on the next flush, one tick after it's asked for, and switches the mode to `battle_25djrpg`.
- `game_over_requested` has no payload. A lost fight publishes it, and `GameLoop` switches to `game_over` and opens the Game Over screen. `BattleSystem` never opens menus itself.

### Settings Events

`settings_changed` has no payload. Settings live in one shared `Settings` object (`src/core/settings/settings.ts`), which the menu changes in place, so subscribers read it directly. `createGame` subscribes and saves the settings to storage. `bindDisplay` (`src/core/settings/displaySettings.ts`) subscribes and applies render scale, window size and fullscreen to the platform. When the platform reports a fullscreen change itself (a refusal, Escape, the page's button), it updates `settings.fullscreen` and publishes `settings_changed` so the menu redraws. Look sensitivity and invert need no event: `GameLoop` reads them every tick.

## Pitfalls to Avoid

1. Events indicate what happened, not what should happen. Keep payloads informational, do not pack direct mutations.
2. Immediate handlers create execution stalls. Subscribers handle tasks lazily or queue them.
3. Avoid buffer volatility. Decompressing files into memory scales footprints significantly. Large ambient tracks or background music loops must be routed via streaming targets instead of being cached.
4. Read the old value before you overwrite it. A `previousMode` read after `gameMode` is assigned equals `currentMode`, so the change looks like a no-op and the event is silently dropped.

## Navigation

- **[Index](INDEX.md)** - Project overview and documentation index
- **[Portability Rules](portability-rules.md)** - All portability enforcement rules and constraints
- **[Architecture](architecture.md)** - High-level architecture, design principles, and platform strategy
- **[Rendering](rendering.md)** - Rendering system, lighting, day/night cycle, and display size
- **[Audio](audio.md)** - Sounds, voices, mix buses, fades, ambience, music, and the web and stub backends
- **[Camera](camera.md)** - Camera system and mathematical formulas
- **[Systems](systems.md)** - World, party, input, collision, geometry, and menu systems
- **[Battle](battle.md)** - Fights: starting one, turns and ATB, commands, the field and battle camera
- **[Controls](controls.md)** - Keyboard, mouse and controller bindings
- **[Data Formats](data-formats.md)** - Chunk, settings, and save data formats
- **[Project Structure](project-structure.md)** - Code organization and project structure
- **[Performance](performance.md)** - Code size and boot time on every commit: method, results, limits
- **[Porting Strategy](porting-strategy.md)** - Porting approach, learning path, and publishing
