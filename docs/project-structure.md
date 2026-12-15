# Project Structure

## Table of Contents

- [Naming Conventions](#naming-conventions)
- [Code Organization Principles](#code-organization-principles)
- [Project Directory Structure](#project-directory-structure)
- [Public Directory Structure](#public-directory-structure)
- [Root Level Configuration](#root-level-configuration)
- [Testing](#testing)
- [Future Structure](#future-structure)
- [Navigation](#navigation)

## Naming Conventions

- TS files use camel case
- Every TS file will have a unique name. Vite has some issues with files that share names.
- Core files get "dibs on" generic naming

## Code Organization Principles

**When to Use Classes:**

- Stateful systems with lifecycle (World, GameLoop, Renderer, Input, Clock)
- Complex state with multiple methods
- Platform implementations that implement service interfaces

**When to Use Factory Functions:**

- Simple data structures (Camera, CollisionContext, InputState)
- Objects that are primarily data with minimal behavior
- Configuration objects

**When to Use Pure Functions:**

- Math utilities (matrix operations, quaternions, vectors)
- Stateless transformations
- Helper functions

**Data Structure Pattern:**
Simple data structures should be plain objects created via factory functions:

- `createCamera()` → `Camera`
- `createAABB()` → `AABB`
- `createCollisionContext()` → `CollisionContext`

Methods on data structures should be pure functions:

- `aabbContains(aabb, point)` instead of `aabb.contains(point)`
- `getCameraMatrix(camera, aspect)` instead of `camera.getMatrix(aspect)`

This pattern:

- Keeps data serializable
- Makes functions testable in isolation
- Avoids class overhead for simple data
- Maintains consistency with portability goals

## Project Directory Structure

```text
src/
├─ core/
│  ├─ camera.ts               # 3D camera math and logic
│  ├─ camera.spec.ts          # Flat move directions and the camera matrix, filled in place
│  ├─ chunkLoader.ts          # Chunk JSON parsing and mesh creation, loading through a ChunkSource, kept chunks
│  ├─ chunkLoader.spec.ts     # Mesh placement and collision per shape, schema version, NPCs, loadChunk's fallbacks
│  ├─ chunkRetry.ts           # When to ask again for chunks that couldn't be fetched: one timer, longer waits each time
│  ├─ chunkRetry.spec.ts      # Doubling waits, the limit, starting over once everything has loaded
│  ├─ chunkStreamer.ts        # Loads and unloads chunks around the player, for every platform; ChunkUpdater
│  ├─ chunkStreamer.spec.ts   # Chunk streaming when loads finish out of order
│  ├─ collision.ts            # Collision logic
│  ├─ collision.spec.ts       # Player box, hitsAnyAABB, wall slides, corners and ties, two walls, flush is stuck, scratch reuse
│  ├─ conversation.ts         # What a press does while someone is talking: close the line, move and pick a choice
│  ├─ conversation.spec.ts    # Closing, picking, Back as the refusal, wrapping, with three options
│  ├─ combat.ts               # Combat rules: HP, attacks, battle outcome (pure)
│  ├─ combat.spec.ts          # Sheets, HP clamping, damage and battle outcomes
│  ├─ combatSheets.ts         # Player and enemy sheets and attacks, fixed templates
│  ├─ debugView.ts            # Fills the F3 overlay's view in place, a section per mode
│  ├─ debugView.spec.ts       # One view reused, sections kept while null, the chunk follows the camera
│  ├─ events.ts               # Eventing pub/sub systems
│  ├─ events.spec.ts          # Event bus: delivery order, a handler's events wait a flush, swapped queues deliver once
│  ├─ flags.ts                # Game-wide flags: has, set, clear, match (only true is stored)
│  ├─ flags.spec.ts           # Set, cleared means deleted, never false in a save
│  ├─ gameLoop.ts             # Game loop logic
│  ├─ gameState.ts            # Game State logic
│  ├─ input.ts                # Player input logic
│  ├─ instance.ts             # Instance systems
│  ├─ interaction.ts          # What Interact reaches (nearest in range and in front), opens NPC speech
│  ├─ modeSystem.ts           # What every game mode plugs into the loop with, and the table of them
│  ├─ overheadOverlays.ts     # Places the speech bubble and interact prompt over NPCs' heads
│  ├─ party.ts                # Party logic
│  ├─ scene.ts                # Scene system
│  ├─ lane.ts                 # The scene's ring: wrapX and dx, the short way round
│  ├─ lane.spec.ts            # Wrapping, crossing the seam, never the long way
│  ├─ parallax.ts             # Where the scene's backdrop blocks land on screen, each layer on its own ring
│  ├─ parallax.spec.ts        # Layer speed, repeats across the screen, no jump at the seam
│  ├─ sceneShadow.ts          # A scene shadow as a stack of strips, leaning away from the scene's light
│  ├─ sceneShadow.spec.ts     # From the feet with no gaps, length and its limit, lean, round or straight sides
│  ├─ world3D.ts              # World system: day clock, look, movement and collision
│  ├─ world3D.spec.ts         # Dawn announced once, pitch clamp, stopping at a wall, camera synced in place
│  ├─ world.ts                # World and chunking logic, hidden NPCs, entrances, duplicate id warning
│  ├─ world.spec.ts           # Boundary walls between chunks, cached mesh/NPC/collision lists
│  ├─ audio/
│  │  ├─ audioSystem.ts       # Owns sound handles, turns audio events into AudioService calls
│  │  ├─ audioSystem.spec.ts  # Tests for audio event handling (stub audio)
│  │  ├─ modeAudio.ts         # Game mode and day phase changes -> ambience requests (day/night bed, fight start sound)
│  │  ├─ modeAudio.spec.ts    # Scenario tests for mode-driven audio (stub platform)
│  │  ├─ modeMusic.ts         # Game mode and day phase changes -> music requests, one current track, crossfaded
│  │  └─ modeMusic.spec.ts    # Scenario tests for mode-driven music (stub platform)
│  ├─ battle/
│  │  ├─ battle.ts            # Battle state types: combatants, phase, ready queue, log, commands. findCombatant
│  │  ├─ battleField.ts       # Where a fight stands (party and enemy lines) and the battle camera, pure layout math
│  │  ├─ battleField.spec.ts  # Facing, line placement and spacing, and the camera's pitch, distance and aim
│  │  ├─ battleMenu.ts        # The party's unconfirmed choice: Command, then Target, Back between them
│  │  ├─ battleScreen.ts      # Builds the BattleView in place each frame, words the log
│  │  ├─ battleSounds.ts      # Voices the log: one sound request per entry that has a sound, as it arrives
│  │  ├─ battleSystem.ts      # Starts a fight on Yes, runs turns and beats, resolves commands, ends it
│  │  ├─ enemyAi.ts           # The enemy's command for its turn (basic attack on the first standing)
│  │  └─ enemyAi.spec.ts      # Enemy target choice, skipping party members who are down
│  ├─ lighting/
│  │  ├─ clouds.ts            # Cloud cycle timing, shared with the sky shader
│  │  ├─ clouds.spec.ts       # Cloud time wraps with no jump, whole noise periods per cycle
│  │  ├─ environment.ts       # Day/night cycle: sun, moon, ambient, and which body casts shadows
│  │  ├─ environment.spec.ts  # Shadow caster choice and its dawn/dusk crossfade
│  │  ├─ renderSystem.ts      # Declares the frame to the renderer: camera, lighting, draws
│  │  ├─ skyPalette.ts        # TimeOfDayPalette keys: sky, light colors, ambient, stars (holds, wrap), pure
│  │  ├─ skyPalette.spec.ts   # Holds, wrap, continuity, dawn/sunset on the sun's horizon crossings
│  │  ├─ stars.ts             # Star twinkle timing, shared with the sky shader
│  │  └─ stars.spec.ts        # Star time wraps with no jump, whole twinkle slots per cycle
│  ├─ menu/
│  │  ├─ menu.ts              # Menu screen type
│  │  ├─ menuSystem.ts        # Start-up, pause and Debug menus: screens, navigation, values
│  │  └─ menuSystem.spec.ts   # Menu tests, direct and through GameLoop (stub platform)
│  ├─ settings/
│  │  ├─ settings.ts          # Player settings, defaults, and validated load/save as JSON
│  │  ├─ settings.spec.ts     # Settings parsing, clamping and storage round-trip
│  │  ├─ displaySettings.ts   # Applies display settings, mirrors the platform's fullscreen state
│  │  ├─ displaySettings.spec.ts # Fullscreen requests, refusals and outside changes (stub display)
│  │  └─ debugSettings.ts     # Debug screen values (wireframe, shadows, bias, time), never saved
│  ├─ scenarios/              # Scenario specs that cross systems (stub platform)
│  │  ├─ battle.spec.ts       # Starting a fight on Yes, the world waiting, pause and quit, coming back
│  │  ├─ battleContact.spec.ts # Fights that start on touch: walking in, only stepping in counts, the instance
│  │  ├─ battleAtb.spec.ts    # ATB: full start, filling from sim time, waiting, Active vs Wait, the Battle Mode setting
│  │  ├─ battleDefeat.spec.ts # A win hides the NPC for good (reload test), a loss keeps it, duplicate id warning
│  │  ├─ battleView.spec.ts   # The battle screen's view: who's who, hidden enemy HP, wording, hiding, a fresh fight
│  │  ├─ battleRun.spec.ts    # Running away: Run row, getting away, encounters you can't flee, enemies that keep damage
│  │  ├─ battleRunUp.spec.ts  # Running to the target and back: the hit lands on arrival, skips, pause, no run after the last
│  │  ├─ battleSounds.spec.ts # Battle sounds from the log: on landing not confirm, once each, a fresh fight from its start
│  │  ├─ battleStage.spec.ts  # The field and its layout, the battle camera, billboards, blob shadows, battle debug rows
│  │  ├─ battleTurns.spec.ts  # Turn loop: Command/Target/Back, one confirm once, beats, pause, log order, win/lose
│  │  ├─ battleEnemyCommand.spec.ts # A refused enemy command throws, enemies can't run (enemyAi mocked)
│  │  ├─ choice.spec.ts       # NPC Yes/No choice: selection, Interact and Back picks, choice_made, pause
│  │  ├─ collision.spec.ts    # Walking diagonally into a corner stops outside the box, and can back away; low cubes are walked through (known bug)
│  │  ├─ debugMenu.spec.ts    # Debug screen: wireframe, shadows, bias and time reach the renderer
│  │  ├─ debugOverlay.spec.ts # F3 shows and hides the overlay, its sections by mode, the chunk loading in
│  │  ├─ flags.spec.ts        # Flags start empty, survive mode changes, reset on New Game
│  │  ├─ frameCap.spec.ts     # Catch-up after a stall is capped at a quarter second
│  │  ├─ gameOver.spec.ts     # A lost fight goes to Game Over, keeps the enemy, only Return to Title leaves
│  │  ├─ interaction.spec.ts  # NPC speech: facing, reach, opening, closing, the world waiting
│  │  ├─ look.spec.ts         # Look timing: mouse once per frame, stick per tick
│  │  ├─ modeChange.spec.ts   # Game mode changes
│  │  ├─ npc.spec.ts          # NPC collision, and its billboard's texture and placement
│  │  ├─ pause.spec.ts        # Pause, resume and quit-to-menu
│  │  ├─ presses.spec.ts      # Presses on a frame with no tick wait for the next one, used once
│  │  ├─ scene.spec.ts        # 2D scene movement: along the ring, into depth, facing, spawn on every entry, the room's interactables, when they show, the draw order, bumping into things and sliding along them, what Interact would reach, states, talking and the key-and-door puzzle
│  │  ├─ sceneDraw.spec.ts    # 2D scene drawing: bezel, then game area in logical units, clipped to it, no fade, no world under it, you in the middle at your depth, floor lines scrolling across the seam, then the room's boxes and you, back to front, the interact prompt over its box
│  │  └─ timeOfDay.spec.ts    # Day clock: advances per tick, wraps, stands still when frozen
│  └─ math/                   # Shared engine math logic
│     ├─ aabb.ts              # Axis aligned bounding box
│     ├─ aabb.spec.ts         # Contains and intersects with touching edges counted, center, size, fresh default boxes
│     ├─ mathHelpers.ts       # Matrix/vector/etc math helper methods
│     └─ mathHelpers.spec.ts  # View, perspective and ortho matrices, ortho fit per aspect, projection, multiply order, quaternions, smoothstep, lerp
├─ services/
│  ├─ renderer.ts             # Abstract Renderer interface
│  ├─ input.ts                # Abstract Input service
│  ├─ clock.ts                # Time service
│  ├─ chunkSource.ts          # Chunk files by coordinates, as text: the platform fetches, core parses
│  ├─ audio.ts                # Abstract Audio service interface
│  ├─ display.ts              # Display service: render scale, window size, fullscreen
│  ├─ battleOverlay.ts        # Battle screen interface and the BattleView/CombatantView it draws
│  ├─ debugOverlay.ts         # F3 debug overlay interface and the DebugView it draws
│  ├─ menuOverlay.ts          # Menu overlay interface and the MenuView it draws
│  ├─ promptOverlay.ts        # Interact prompt interface and the PromptView it draws
│  ├─ speechOverlay.ts        # Speech bubble interface and the SpeechView it draws
│  ├─ save.ts                 # Save data and save service (seam only, not implemented)
│  ├─ storage.ts              # Key-value storage service (settings, later saves)
│  └─ platform.ts             # Platform services interface
├─ platforms/
│  ├─ web/
│  │  ├─ webBootstrap.ts      # Bootstraps the webGL game engine
│  │  ├─ webClock.ts          # Web platform clock implementation
│  │  ├─ webClock.spec.ts     # Time and delta both in seconds, still between updates
│  │  ├─ webChunkSource.ts    # Web ChunkSource: chunk JSON files over fetch
│  │  ├─ webChunkSource.spec.ts # File names from coordinates, missing files, Vite's HTML fallback, offline
│  │  ├─ webDisplay.ts        # Canvas fills its container, render scale, fullscreen on the container
│  │  ├─ webDisplay.spec.ts   # Canvas sizing, render scale, fullscreen and refusals (fake DOM)
│  │  ├─ localStorageStore.ts # Key-value storage on localStorage, never throws
│  │  ├─ localStorageStore.spec.ts # Blocked storage, and the KeyValueStore contract
│  │  ├─ uiText.ts            # The UI's sans-serif font, and rows with a fixed slot for the selection mark
│  │  ├─ rendering/
│  │  │  ├─ webGLRenderer.ts  # WebGL2 renderer: shaders, shadow map, depth and lit passes
│  │  │  ├─ webGLRenderer.spec.ts # Setup and a frame's draws, counted on a fake GL context
│  │  │  ├─ drawList.ts       # A frame's draws, copied in and replayed in endFrame
│  │  │  ├─ drawList.spec.ts  # Copies scratch matrices, keeps call order, pool reuse
│  │  │  ├─ shadowMath.ts     # Light view-projection for the shadow map, texel-snapped
│  │  │  ├─ shadowMath.spec.ts # Centering, overhead light, no shimmer as the focus moves
│  │  │  ├─ scissorRect.ts    # fillRect's and clipToRect's rect, logical units to whole GL scissor pixels, and the overlap of two scissor rects
│  │  │  └─ scissorRect.spec.ts # Exact fit, y flip, letterbox bars, scaling, whole pixels, overlap
│  │  ├─ input/
│  │  │  ├─ webInput.ts       # Web input state management
│  │  │  ├─ webInput.spec.ts  # Gamepad mapping tests (faked navigator.getGamepads)
│  │  │  ├─ webInputService.ts # Web input service implementation
│  │  │  └─ webInputService.spec.ts # Keys, menu pointer priority, losing the cursor (fake DOM)
│  │  ├─ menu/
│  │  │  ├─ webMenuOverlay.ts # Menu drawn as text on a 2D canvas overlay, hit-tests the mouse
│  │  │  ├─ webMenuOverlay.spec.ts # Drawing, mouse hit areas against drawn text, scrolling (fake DOM)
│  │  │  ├─ menuHitTest.ts    # Mouse position to menu item, and menu scrolling (pure math)
│  │  │  └─ menuHitTest.spec.ts # Hit-test, CSS-scaling and scrolling tests
│  │  ├─ overlays/
│  │  │  ├─ webBattleOverlay.ts # Battle screen, a first pass: log banner, enemy names, party panel, commands
│  │  │  ├─ webBattleOverlay.spec.ts # Marks by shape, defeated styling, reused rows, text scale (fake DOM)
│  │  │  ├─ webDebugOverlay.ts # F3 panel, DOM text under the menu, refreshed about 5 times a second
│  │  │  ├─ webDebugOverlay.spec.ts # Signed columns, compass, clock, sun height, refresh and hiding (fake DOM)
│  │  │  ├─ webErrorScreen.ts # Covers the game with a message once it has stopped for good
│  │  │  ├─ webErrorScreen.spec.ts # The message, odd errors, above the menu, the cursor given back (fake DOM)
│  │  │  ├─ webPromptOverlay.ts # Interact key hint over the target, label follows the last device
│  │  │  ├─ webPromptOverlay.spec.ts # Text size, label per device, hiding
│  │  │  ├─ webSpeechOverlay.ts # Speech bubble, a placed div over the canvas, with choice rows
│  │  │  └─ webSpeechOverlay.spec.ts # Choice rows: the selected mark, reused rows, hiding
│  │  └─ audio/
│  │     ├─ webAudioService.ts # Web audio playback and mixing service
│  │     └─ webAudioService.spec.ts # Playback, loading, autoplay retry, and the AudioService contract
│  ├─ stub/
│  │  ├─ nullRenderer.ts      # Stub renderer for testing/validation
│  │  ├─ nullRenderer.spec.ts # Tests for stub renderer
│  │  ├─ nullBattleOverlay.ts # Stub battle screen, keeps a deep copy of the last view and counts renders
│  │  ├─ nullDebugOverlay.ts  # Stub F3 overlay, keeps a deep copy of the last view and counts renders
│  │  ├─ nullMenuOverlay.ts   # Stub menu overlay, keeps the last view for tests
│  │  ├─ nullPromptOverlay.ts # Stub interact prompt, keeps a copy of the last view
│  │  ├─ nullSpeechOverlay.ts # Stub speech bubble, keeps a copy of the last view and counts renders
│  │  ├─ memoryStore.ts       # Stub key-value storage, in memory
│  │  ├─ stubDisplay.ts       # Stub display, records requests, tests play the platform's side
│  │  ├─ stubBootstrap.ts     # Stub platform bootstrap
│  │  ├─ stubClock.ts         # Stub clock implementation
│  │  ├─ stubInput.ts         # Stub input implementation
│  │  └─ stubAudioService.ts  # Stub audio service implementation
│  └─ cpu/                    # CPU platform (future)
├─ testing/                   # Test-only helpers, never imported by the game
│  ├─ scenario.ts             # Scenario harness: real GameLoop on the stub platform
│  ├─ battleScenario.ts       # Shared fight steps for battle specs: start, attack, skip, win, lose, a round
│  ├─ fakeDom.ts              # Minimal document/window/canvas fakes for web platform tests
│  ├─ fakeWebAudio.ts         # Minimal AudioContext/Audio/fetch fakes for web audio tests
│  ├─ fakeWebGL.ts            # WebGL2 context that draws nothing and records every call
│  └─ fakeWebGL.spec.ts       # Uniforms told apart by program, finding a program by its uniform
├─ types/
│  └─ common.d.ts             # Common type definitions
├─ index.html                 # HTML entry point for web platform
├─ game.ts                    # createGame(platform): wires settings, display, audio, chunks, GameLoop
├─ game.spec.ts               # Boot smoke test: createGame on the stub platform, a whole session
├─ runGame.ts                 # Boots the game and runs its frames, stops and reports the first error
├─ runGame.spec.ts            # One frame at a time, a failed boot, a frame that throws
├─ projectStructure.spec.ts   # Fails when this tree and src/ disagree (see Testing)
└─ main.ts                    # Entry point: picks the platform, hands the game to runGame, shows the error screen if it stops
```

## Public Directory Structure

```text
public/
├─ chunks/                    # Chunk JSON files
│  └─ {fileX}_{fileZ}.json    # Offset-based naming (fileX = chunkX + 10000)
└─ assets/
   ├─ images/                 # Textures, asset ID naming (<who>_<state>_<frame>, e.g. circle_sleep_1.png, see data-formats.md)
   └─ audio/                  # Audio files, file name is the sound ID
      ├─ ambient_day.ogg      # snake_case, led by purpose. The day's bed, crossfaded with the night's
      ├─ ambient_night.ogg    # The night's bed
      ├─ music_field.ogg      # Exploring by day: the world and the instance
      ├─ music_field_night.ogg # Exploring by night, crossfaded with the day's
      ├─ music_scene.ogg      # The 2D scene
      ├─ music_battle.ogg     # A fight
      ├─ music_game_over.ogg  # Game Over, plays once
      ├─ sfx_battle_start.ogg # A fight starting
      ├─ sfx_hit.ogg          # A hit landing
      ├─ sfx_defeated.ogg     # Someone going down
      └─ ui_menu_select.ogg   # Played when a menu item is chosen
```

Chunk files use offset-based naming to prevent negative coordinates in filenames. See [Data Formats](data-formats.md) for details.

## Scripts Directory Structure

```text
scripts/
├─ audio-aliases.sh           # FFMPEG trim and compression scripts
├─ mutate.sh                  # Mutation check: break a line on purpose, see if a spec notices
└─ bench/                     # Size and boot benchmark of every commit (performance.md)
   ├─ bench.mjs               # pnpm bench: only new commits, appended, with a reference check
   ├─ size-pass.mjs           # Build each commit, measure its JS
   ├─ perf-pass.mjs           # Build each commit, time its boot in headless Chromium
   ├─ build.mjs               # git archive + install + vite build, outside the repo
   ├─ measure-boot.mjs        # In-page timing: first WebGL draw, frames, long tasks
   ├─ lib.mjs                 # Pure helpers (stats, CSV), tested by lib.test.mjs
   └─ results/                # Raw CSVs and env.json per run, committed
```

## Root Level Configuration

Root level configuration:

- `package.json` - Project dependencies and scripts
- `pnpm-lock.yaml` - Dependency lock file
- `pnpm-workspace.yaml` - pnpm settings: the bench package in `scripts/bench`, and which dependencies may run install scripts
- `tsconfig.json` - TypeScript configuration
- `vite.config.mts` - Vite build configuration
- `vitest.config.ts` - Test configuration: mocks and stubbed globals restored after every test
- `.eslintrc.json` - Lint rules: airbnb-base with TS-aware overrides
- `.claude/` - Claude Code settings: hooks run the gates (typecheck after edits, tests and lint before stopping), docs edits ask first
- `LICENSE` - Project license
- `README.md` - Project documentation
- `CLAUDE.md` - Rules for Claude working in this repo
- `DESIGN.md` - Entry point to the design docs
- `docs/` - Project documentation directory

## Testing

Specs sit next to the code they test (`*.spec.ts`). `pnpm test` runs them all, `pnpm test:coverage` adds a coverage report.

- **Scenario tests** (`src/testing/scenario.ts`): `createScenario()` runs the real `GameLoop` on the stub platform, one fixed tick per frame, and gives `press`, `tick`, `frame` and `click`. Use it for anything that crosses systems (modes, menus, look, audio rules) instead of building a loop by hand.
  - **Timing rule:** events flush at the end of each tick, so a request published while handling an event (e.g. audio reacting to a mode change) is handled on the next tick.
- **The stub platform behaves like the real one.** `StubInput` clears one-shot actions once read, like `WebInputService`, so a `press` is seen by exactly one frame.
- **Contract tests:** the same suite runs against a stub and its web implementation (`AudioService`, `KeyValueStore`), so passing on the stub means the same thing as passing on the real backend. Add one when adding a service.
- **Web platform tests:** browser APIs are replaced by small fakes (`fakeDom.ts`, `fakeWebAudio.ts`) that only implement what our code calls. No DOM library.
- **Boot smoke test** (`src/game.spec.ts`): the same wiring `main.ts` runs, on the stub platform, through a whole session.
- **Clean state:** `vitest.config.ts` restores spies, mocks and stubbed globals after every test.
- **This doc is a gate** (`src/projectStructure.spec.ts`): every file in `src/` must appear in the tree above, and every file in the tree must exist. Adding, moving or deleting a file turns `pnpm test` red until the tree matches. It checks names only, so keep the descriptions honest by hand. The private platform folders are skipped.

## Future Structure

Future:

- `platforms/native/`
- `platforms/console/`

No rewrites. Just additions.

## Navigation

- **[Index](INDEX.md)** - Project overview and documentation index
- **[Portability Rules](portability-rules.md)** - All portability enforcement rules and constraints
- **[Architecture](architecture.md)** - High-level architecture, design principles, and platform strategy
- **[Rendering](rendering.md)** - Rendering system, lighting, day/night cycle, and display size
- **[Events and State](events.md)** - The event bus, global state, and the event reference
- **[Audio](audio.md)** - Sounds, voices, mix buses, fades, ambience, music, and the web and stub backends
- **[Camera](camera.md)** - Camera system and mathematical formulas
- **[Systems](systems.md)** - World, party, input, collision, geometry, and menu systems
- **[Battle](battle.md)** - Fights: starting one, turns and ATB, commands, the field and battle camera
- **[Controls](controls.md)** - Keyboard, mouse and controller bindings
- **[Data Formats](data-formats.md)** - Chunk, settings, and save data formats
- **[Porting Strategy](porting-strategy.md)** - Porting approach, learning path, and publishing
