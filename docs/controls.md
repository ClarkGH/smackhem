# Controls

Which keys and buttons do what. Everything works on both a controller and a keyboard with mouse, and follows the usual PC and console habits, so nothing needs explaining in game.

## Table of Contents

- [Principles](#principles)
- [Gameplay](#gameplay)
- [Menus](#menus)
- [Debug](#debug)
- [Open Questions](#open-questions)
- [Navigation](#navigation)

## Principles

- **Standard first.** Every player-facing control follows a common PC or console convention, so nothing needs explaining.
- **Controller-first (Rule I-2).** Everything is playable with two sticks and face buttons, and keyboard and mouse cover the same actions.
- **Intent, not hardware (Rule I-1).** The platform turns keys, buttons and the mouse into `PlayerIntent`. Core never sees a key name.
- **Debug keys live on the F-keys**, out of the way of play. Everything else debug lives on the pause menu's Debug screen, so it works on a controller.

Controller buttons use the browser's standard gamepad layout, named by Xbox labels: **A** bottom, **B** right, **X** left, **Y** top. PlayStation is Cross / Circle / Square / Triangle in the same positions. Nintendo controllers swap A/B, and on PC that's left for rebinding (planned).

With several controllers connected, the game reads the first one with the standard layout. Choosing between them comes later.

Status: ✅ works now, 🔜 planned.

**How look works.** The mouse reports a distance moved, and the right stick reports a turn rate, so they're handled separately:
- Mouse movement is added up over a frame and applied once, on the next simulation tick. Look speed is the same at any frame rate, and nothing is lost on a frame that runs no tick.
- The stick turns at up to 2.5 rad/s (about 143°/s) at full tilt, applied every tick.
- Mouse movement made while a menu is open is dropped, so starting a game never jolts the camera.
- On the web, keys held when the page loses focus (another window, a browser dialog) are forgotten, because their release never arrives. Otherwise you'd keep walking when you came back.

Buttons and action keys act on the press, not while held. Holding a direction key still scrolls through a menu. The sticks ignore drift below 0.15.

## Gameplay

| Action | Keyboard / mouse | Controller | Status |
|---|---|---|---|
| Move | W A S D, arrow keys | Left stick | ✅ |
| Look | Mouse (click the game to capture the cursor) | Right stick | ✅ (separate sensitivity and invert per device in Settings) |
| Interact / talk (with whatever the prompt is over) | E | A | ✅ |
| Close a conversation | E or Escape/Backspace | A or B | ✅ |
| Instance toggle *(temporary)* | Space | Y | ✅ |
| Pause menu | Escape | Start | ✅ |

**Talking:**
- A small prompt over a character shows that Interact will reach them. Its label follows the device you last touched: **E** on keyboard, **Ⓐ** on a controller.
- A conversation holds everything until you close it, so it waits for however long you take to read. You can't move or look, the day stops, and the instance toggle does nothing. The pause menu still opens.
- **In the world** you talk to the nearest character within 2 units and within 45° of where you're looking. **In the instance** the circle talks to the nearest one within 2 units in any direction.

## Menus

| Action | Keyboard / mouse | Controller | Status |
|---|---|---|---|
| Move the selection | ↑ ↓ or W S | D-pad, left stick push | ✅ |
| Change a value | ← → or A D, or click `<` `>` | D-pad ← →, left stick push | ✅ |
| Choose | Enter or E, or click | A | ✅ |
| Back | Escape or Backspace, or right-click | B | ✅ |
| Select with the mouse | Hover (disabled items highlight but can't be chosen) | — | ✅ |

Back on the main menu does nothing: there's no screen above it.

**In the pause menu:** Escape (or Backspace, B, right-click) steps back one level, and at the Pause screen it resumes. Start closes the pause menu from any screen. On the web, losing the captured cursor during play (pressing Escape, switching windows) also pauses; click the world after resuming to capture it again.

In fullscreen, Escape belongs to the browser and leaves fullscreen, so use Backspace (or B) to go back in menus there.

The cursor stays free while a menu is open, and clicking a menu never captures it. After New Game, clicking the world captures the cursor for mouse look.

## Debug

Toggleable, never needed to play (Rule D-1).

| Action | Key | Status |
|---|---|---|
| Debug HUD | F3 (dev server only) | ✅ |
| Debug screen | Pause menu → Debug (dev server only) | ✅ |

**Debug HUD:** F3 steps it Off → Stats → Full → Off. Stats shows the frame rate and how many chunks are loaded, small enough to leave on while playing. Full adds the game mode and, while exploring, the camera's position, chunk, facing, time of day, the sun's height and which body casts shadows. In the instance it adds the circle's position. It sits under the pause menu, so an open menu covers it. The Debug screen's **HUD** row does the same on a controller, and **HUD Side** moves it to the top-right when the left is in the way.

The Debug screen's rows are explained where they're used: Wireframe, Shadows, Shadow Bias and Time of Day in [Rendering](rendering.md#shadows), the billboard, blob shadow and battle camera and layout rows in [Battle](battle.md#debug). **Enter 2D Scene** opens the 2D scene. You leave through its door, once it's unlocked. Escape pauses there, as usual.

**Not built yet.** Each gets a spike first, to weigh its trade-offs:

- **Show Collision:** draw every collision box, walls and NPCs, as a wireframe.
- **Start Fight:** start `debug_crowd`, `debug_boss` or `debug_cornered` from the Debug screen.
- **Day speed:** run the day clock at ×10 or ×60, with the simulation tick unchanged.
- **Free cam:** a dev camera with full control. `PlayerIntent.toggleCamera` is reserved for it.
- **Pause and step:** freeze the simulation and advance it one tick at a time.
- **Per-system timings:** they need a clock, which core can't read (T-2), so they'd live in the platform.
- **A console with typed commands:** keyboard-only, which breaks controller-first (I-2). The Debug screen covers the same ground.

## Open Questions

- **The mode toggles are temporary.** Eventually world events will start instances and 2D scenes, not buttons:
  - Space/Y (instance) will be freed. Until then Space is fine: it usually means jump, but the game has none.
  - The 2D scene is entered through a door in the 3D world, or from the Debug menu. You leave through its door.
- **The `pause` intent's name.** It drives the instance toggle, not a pause. Renaming it (e.g. `toggleInstance`) would free "pause" for the real pause menu.
- **Key remapping (TBD).** Rebinding keys in Settings is planned. Still to settle:
  - **What a binding stores:** the physical key, not the character it types, so a binding survives a change of keyboard layout. The web already matches movement and Interact this way. Prompts still need to show the character printed on the key. Browsers only offer that in some cases, and a desktop build will need its own way. The stored form has to be one that both the web and desktop builds can read.
  - **Fixed keys:** Escape, Backspace and Enter can't be rebound. They're the same on every keyboard, so the rebinding screen itself always works.
  - **Controller remapping:** later, not part of the first version.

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
- **[Data Formats](data-formats.md)** - Chunk, settings, and save data formats
- **[Project Structure](project-structure.md)** - Code organization and project structure
- **[Performance](performance.md)** - Code size and boot time on every commit: method, results, limits
- **[Porting Strategy](porting-strategy.md)** - Porting approach, learning path, and publishing
