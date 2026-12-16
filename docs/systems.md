# Systems

How each part of the game works: the world and its chunks, shapes, input, instances, the party, collision, talking, scenes and menus. Each section says what a system owns and where its code is.

## Table of Contents

- [World System](#world-system)
  - [World Structure](#world-structure)
  - [Chunk Definition](#chunk-definition)
  - [Chunk Streaming](#chunk-streaming)
- [Geometry Rules (Intentional Constraints)](#geometry-rules-intentional-constraints)
- [Geometric Mesh Generation](#geometric-mesh-generation)
  - [Cube Mesh](#cube-mesh)
  - [Pyramid Mesh](#pyramid-mesh)
  - [Sphere Mesh (UV Sphere)](#sphere-mesh-uv-sphere)
  - [Plane Mesh](#plane-mesh)
  - [Prism Mesh](#prism-mesh)
- [Input System (Console-Ready)](#input-system-console-ready)
  - [Input Intent](#input-intent)
  - [Bare Web Input Backend](#bare-web-input-backend)
  - [Console Input Backend (Future)](#console-input-backend-future)
- [Instance System](#instance-system)
  - [Instance System Architecture](#instance-system-architecture)
  - [Instance Transition](#instance-transition)
  - [Instance Character Management](#instance-character-management)
  - [Separation of Concerns](#separation-of-concerns)
- [Party System (Drakkhen-Style)](#party-system-drakkhen-style)
  - [Party Structure](#party-structure)
  - [Party/Enemy Behavior](#partyenemy-behavior)
- [Collision System](#collision-system)
- [Interaction System](#interaction-system)
- [Scene System](#scene-system)
  - [Measuring on the Ring](#measuring-on-the-ring)
- [Menu System](#menu-system)
- [Navigation](#navigation)

## World System

### World Structure

```typescript
World {
    activeChunks: Map<ChunkID, Chunk>
}
```

Each chunk is:

- Static geometry
- Collision bounds
- No logic

### Chunk Definition

```typescript
Chunk {
  id: ChunkID;
  bounds: AABB;
  collisionAABBs: AABB[]; // NPC boxes included, the same objects as Npc.collisionAABB
  meshes: StaticMesh[];
  hasContent: boolean;
  npcs: Npc[];
}

Npc {
  id: string;
  textureId: string; // asset ID
  position: Vec3;    // world space, base of the sprite
  size: number;
  collisionAABB: AABB;
  line: string;
  encounterId?: string;              // makes it hostile
  startsFightOn: 'talk' | 'touch';   // always set once loaded
}

StaticMesh {
  mesh: MeshHandle;
  transform: Mat4;
  color: Vec3;
}
```

### Chunk Streaming

- Player position determines active radius
- **Only on entering another chunk:** `createGame`'s frame compares the player's chunk coordinates as plain numbers (`World.getChunkIndex`), and calls the platform's chunk updater only when they change. The frames in between allocate nothing: no call, no Promise (M-1). Quitting to the main menu moves the camera back to the start, which counts as a change.
- Load:
  - Current chunk
  - Adjacent chunks (within `CHUNK_LOAD_RADIUS`)
- Unload far chunks (outside active radius)

**Loading Implementation:**

- Chunks are loaded **asynchronously** from JSON files via `fetch()`
- Multiple chunks load in **parallel** using `Promise.all` for performance
- Chunk loading is **non-blocking** in the game loop (fire-and-forget pattern)
- Loaded chunks are **cached in memory** to avoid re-fetching/re-parsing
- Pending chunk loads are tracked to avoid duplicate requests

**Error Handling:**

- Missing chunk files: System creates empty fallback chunk (floor plane only)
- Invalid JSON: Logs error and creates empty fallback chunk
- Network and server errors: an empty fallback chunk stands in, and the chunk is asked for again after 2 seconds, then at doubling waits up to 30. It isn't swapped in on top of the player, or during fights and instances.

This works identically on:

- Web (async `fetch()` with Promise-based loading)
- Desktop (future: same async pattern)
- Console (future: same async pattern)

**Known limits (revisit when they matter):**

Nothing is freed when a chunk unloads, and that is deliberate for now. Two caches keep everything:
- **Renderer mesh cache:** keyed by shape and size (`cube_1`, `plane_10`, …). Chunks share these meshes.
- **`ChunkLoader`'s kept chunks** (core, one per game's chunk updater): every chunk ever loaded, empty stand-ins for missing or broken files included, so walking back is instant and a bad file is only fetched once. Chunks that couldn't be fetched aren't kept.

So GPU memory grows with the number of *distinct shape sizes*, not with how much the player walks, and memory overall grows with the number of chunks visited. With the current hand-made map this is tiny.

**Don't** simply delete GL buffers in `World.removeChunk`. Meshes are shared between chunks, and the chunk cache still holds their handles, so the deleted buffers would be drawn again (missing geometry, or a crash).

| When | Do | Trade-off |
|---|---|---|
| Maps grow large, or long sessions visit many chunks | **Cap the chunk cache** (least recently used chunks dropped). Never delete meshes: the mesh cache is already bounded by the number of distinct sizes. | Revisiting an evicted chunk re-fetches and re-parses it, which can hitch at chunk boundaries. No risk of drawing deleted buffers. |
| The native port (tight video memory, consoles), or maps with many unique mesh sizes | **Reference-count meshes**: add `disposeMesh` to the `Renderer` interface and free a mesh only when no loaded *or* cached chunk still uses it. This also settles W-2 ("chunks own their meshes"): today the renderer owns them and chunks share them. | Getting the counts wrong means drawing deleted buffers, which is worse than the leak it fixes. Needs careful tests. |

**Loading gate (consider when the player can outrun streaming):** today the player can walk into a chunk whose data hasn't arrived yet and briefly see an empty area until it does. Many games instead pause play and show a spinner when the player gets ahead of loading. When it becomes an issue:
- **When to trigger:** fast travel or vehicles, teleports, loading a save (which drops the player somewhere new), or slow storage and networks.
- **How it could fit:** each tick, core checks whether the player's chunk and its neighbors are in `world.activeChunks`. If not, it holds the simulation, the same way `isPaused` does, and shows a loading overlay until they arrive. Rendering keeps running so the spinner animates.
- **Trade-off:** a visible stop is honest and avoids walking into missing geometry, but it interrupts play. Prefer preventing it first, with a larger load radius in the direction of travel or prefetching before teleports, and keep the gate as the fallback.

### Chunk flow

```mermaid
flowchart TD
    A[Player enters another chunk] --> B[List the chunks in the load radius]
    B --> C{In the world?}

    C -- Yes --> G[Render chunk]

    C -- No --> K{Kept from before?}
    K -- Yes --> W
    K -- No --> D[Fetch chunk file]

    D -- got it --> E[Parse JSON, create mesh handles]
    D -- no such file --> S[Empty floor instead]
    D -- fetch failed --> R[Empty floor for now]
    E -- broken file --> S

    E --> P[Keep for the session]
    S --> P
    P --> W{Still in the radius?}
    R --> W
    R -. ask again after 2s, then 4s, up to 30s .-> D

    W -- Yes --> I[Add to the world]
    W -- No --> X[Not added]
    I --> G
```

## Geometry Rules (Intentional Constraints)

- No Curves or Smooth Surfaces: The game will strictly use geometric shapes such as cubes, pyramids, prisms, and planes. This constraint is intentional to simplify the design and rendering pipeline, making it easier to batch objects and optimize performance.
- No Textures: The game will only use solid colors or shaders for visual effects, making it more minimalist and geometric in appearance.
- 3D Spheres/Organic Shapes: While we've added spheres, they'll be used sparingly for specific objects (e.g., environmental details like orbs), and they won't dominate the design language.
- 2D simulated 'Spheres' and weird shapes will be a thing. Don't expect much from the lighting, but we'll do what we can because we must. If we can get a weird parabolic squiggle as a playable character, that looks gorgeous with the lighting, we've done our job.

Why:

- Easy to batch
- Easy to serialize
- Easy to port
- Easy to debug

## Geometric Mesh Generation

The renderer provides methods to generate geometric meshes procedurally. All meshes are created through the `Renderer` interface, ensuring platform-agnostic mesh creation.

### Cube Mesh

For a cube of size `s`, centered at origin:

```typescript
half = s / 2
vertices = [
    // 6 faces * 2 triangles * 3 vertices = 36 vertices
    // Each face: two triangles forming a square
    // Front face: (-h,-h,h), (h,-h,h), (h,h,h), (-h,-h,h), (h,h,h), (-h,h,h)
    // Back face: (-h,-h,-h), (-h,h,-h), (h,h,-h), (-h,-h,-h), (h,h,-h), (h,-h,-h)
    // Left, Right, Top, Bottom faces follow similar pattern
]
```

The cube is generated with proper vertex normals for lighting calculations. Normals are calculated automatically from vertex winding order.

### Pyramid Mesh

For a pyramid of base size `s` and height `h`:

```typescript
half = s / 2
apex = h
// Base: square (2 triangles)
//   (-h,0,-h), (h,0,-h), (h,0,h), (-h,0,-h), (h,0,h), (-h,0,h)
// 4 faces: triangles from base corners to apex
//   Front: (-h,0,h), (h,0,h), (0,apex,0)
//   Back: (h,0,-h), (-h,0,-h), (0,apex,0)
//   Left: (-h,0,-h), (-h,0,h), (0,apex,0)
//   Right: (h,0,h), (h,0,-h), (0,apex,0)
```

### Sphere Mesh (UV Sphere)

**Note:** Performance consideration - sphere generation may be optimized in the future.

For a sphere of radius `r` with `segments` divisions:

```typescript
for lat = 0 to segments:
    theta = (lat * π) / segments
    for lon = 0 to segments:
        phi = (lon * 2π) / segments
        x = r * cos(phi) * sin(theta)
        y = r * cos(theta)
        z = r * sin(phi) * sin(theta)
```

The sphere is generated using UV mapping (latitude/longitude), creating a grid of vertices that form triangles. Higher segment counts produce smoother spheres but require more vertices.

**Note:** Sphere normals are negated after calculation to fix lighting direction (normals point inward by default, need to point outward).

### Plane Mesh

For a plane mesh of size `s` on the XZ plane (Y = 0, typically used for floors):

```typescript
half = s / 2
// Two triangles forming a square on XZ plane
vertices = [
    -h, 0, -h,  // Triangle 1
    h, 0, -h,
    h, 0, h,
    -h, 0, -h,  // Triangle 2
    h, 0, h,
    -h, 0, h,
]
```

**Important:** Plane mesh normals must be negated after calculation. The automatic normal calculation from vertex winding order produces normals pointing DOWN (0, -1, 0), but for floor/ground planes we need normals pointing UP (0, 1, 0) for correct lighting. All normals are negated before mesh creation.

### Prism Mesh

We may revisit and remove prisms/cubes down the line, as cubes and prisms use the same drawing tools.

For a rectangular prism of width `w`, height `h`, depth `d`:

```typescript
halfW = w / 2
halfH = h / 2
halfD = d / 2
// 6 rectangular faces, each as 2 triangles
// Front: (-w,-h,d), (w,-h,d), (w,h,d), (-w,-h,d), (w,h,d), (-w,h,d)
// Back, Left, Right, Top, Bottom follow similar pattern with appropriate coordinate signs
```

The prism allows for non-uniform scaling, creating rectangular boxes of any dimensions.

## Input System (Console-Ready)

### Input Intent

`PlayerIntent` is in [services/input.ts](../src/services/input.ts): movement, look as a mouse distance (`look`) or a stick turn rate (`lookRate`), and one flag per action (interact, back, menu, menu navigation and pointer). Core reads only intent, never keys or buttons (I-1).

### Bare Web Input Backend

- Keyboard → move, interact, instance toggle, menu navigation
- Mouse → look (`look`, a distance)
- Gamepad → move, look (`lookRate`, a turn rate), and the same actions as the keyboard on A / B / Y and the D-pad

The full list of bindings is in [Controls](controls.md).

### Console Input Backend (Future)

- Controller only
- Same intent output

Game logic never sees devices.

## Instance System

The instance system manages the 2D mode where party members, NPCs, and enemies are displayed as 2D sprites in either a frozen 3D scene, as orthographic 3D billboards; or a sidescrolling 2D scene.

### Instance System Architecture

Instances take what they need in from the coordinator and play the music asked. Currently we're exposing public methods in a few places for the gameLoop to call and feed in args. This is subject to change as patterns in the architecture emerge. Each mode's per-tick work now goes through one `update`, the `ModeSystem` interface in `src/core/modeSystem.ts`; opening and closing an instance are still separate public methods.

```typescript
const instance3DSystem = new Instance3DSystem(
    this.collisionContext,
    this.world,
    this.camera,
    this.eventBus,
    this.settings,
    this.interactionSystem,
);
```

### Instance Transition

- **Freeze/Unfreeze**: Currently triggered by space key, freezes the 3D world (timer, sun/moon, game simulation)
- **Camera Pitch**: Transitions to 0 degrees (horizontal) when entering instance mode, and stays level after exiting. With Reduced Motion it levels at once instead of easing
- **Character Transition**: Circle character transitions from camera position forward along the XZ plane into frozen 3D scene
  - Start: Camera's X/Z position at floor level
  - End: Position 3 units forward from camera along forward direction, at floor level
  - Duration: 1.0 second (fixed timestep), or a single tick with Reduced Motion on, which still checks the whole path for walls
  - Interpolation: Linear interpolation (lerp) with smoothstep easing for smooth animation
- **Position Calculation**: Starts at camera position, slides forward along camera's forward vector in XZ plane
- **Transition State**: Managed by instance system, tracks progress and direction
- **Game Mode**: `instance_3d` from the moment the instance is entered. Leaving it plays the transition in reverse, and the mode returns to `world_3d` only when that finishes, so other mode changes (like entering the 2D scene) are blocked mid-transition

#### Linear Interpolation (Lerp)

**Lerp** (linear interpolation) smoothly transitions between two values by blending them based on a parameter `t` (typically 0.0 to 1.0). Used to smoothly animate from starting to end position. In layman's terms it's giving the sliding effect. E.G. It's an animation moving in a straight line.

For scalars:

```typescript
lerp(a, b, t) = a + (b - a) * t
```

- When `t = 0.0`: result = `a` (start value)
- When `t = 1.0`: result = `b` (end value)
- When `t = 0.5`: result = midpoint between `a` and `b`

For vectors (e.g., 3D positions):

```typescript
lerpVec3(a, b, t, out) {
    out.x = a.x + (b.x - a.x) * t;
    out.y = a.y + (b.y - a.y) * t;
    out.z = a.z + (b.z - a.z) * t;
}
```

**Usage in Instance Transitions:**

- Character position smoothly transitions from start position to end position
- `t` is derived from `instanceTransitionProgress` (0.0 to 1.0) using smoothstep for easing
- Progress accumulates over fixed timestep: `progress += dt * direction / duration`
- For reverse transition: `direction = -1.0`, so progress decreases from 1.0 → 0.0
- When a sprite spawns or transitions forward, if the sprite hits collision the animation should reverse and return to the 3d game mode.

**Zero-Allocation Design:**

- `lerpVec3` writes result into existing `out` object (no memory allocation)
- Compliant with RULE M-1: No allocation in hot loops

### Instance Character Management

- The instance has one character so far, the circle. Its position is `GameState.instanceCharacterPosition`, in 3D world space, so depth testing and collision work as in the world.
- Party members, NPCs and enemies in the instance will need their own sprite, collision box and type. That shape isn't designed yet.

### Separation of Concerns

- **`core/instance.ts`**: instance mode state and transitions
- **`core/party.ts`**: party logic (formation, leader). A placeholder for now
- **`core/math/mathHelpers.ts`**: shared helpers (`smoothstep`, `lerpVec3`)

## Party System (Drakkhen-Style)

### Party Structure

```typescript
interface Party {
  leaderTransform: Transform;
  members: PartyMember[4];
}

interface PartyMember {
  class: ClassType;
  offset: Vec3;
  mesh: MeshHandle;
}
```

### Party/Enemy Behavior

- camera moves in 3D sections.
- Party "pops out" from the center and splays out in a line on input or event.
- Party and Instance Transitions:
  - When entering an instance (such as a dungeon or explorable area), the game will switch to a 2D view where the party remains in the scene. The player will not be able to return to first-person exploration during this time.
  - The party will always be displayed as 2D characters when in combat or exploration mode inside an instance.
  - The 3D landscape and any buildings are part of the geometry, but party models and enemies will always remain 2D.
  - Collisions and interaction mechanics will still be governed by the same 3D world logic but applied in the 2D instance (i.e., no physical simulation in the 3D world when in instances, but standard 2D interaction applies).
- Offsets are relative, not simulated
- NPCs and enemies will be 2D models with simple AI patterns that follow set behaviors, including spawning, patrolling, attacking, and reacting to player presence.
- Enemy movement will be constrained to the 2D plane, and they will collide with some 3D environmental features.

**Implementation Note**: Party-specific logic (formation, relationships) will live in the party system, apart from the instance.

This is cheap, readable, and portable.

## Collision System

- Manual (Axis-Aligned Bounding Box) checks.
- 3D camera vs world collision.
- Player vs world.
- No physics engine.
- Deterministic.
- NPCs block the player and the instance circle: their boxes go into the chunk's `collisionAABBs`, so collision needs no NPC-specific code.

This is console-friendly and debuggable.

## Interaction System

`InteractionSystem` (`src/core/interaction.ts`) decides what Interact reaches, and opens conversations.

- **Interactables:**
  - **Aiming:** anything with an `id`, `position` and `size` (`Interactable`) can be aimed at: NPCs and entrances.
  - **What happens:** each kind decides that itself. For an NPC, it opens its line. For an entrance, it asks its yes/no question.
  - **Typing:** `findTarget` is generic, so each kind gets its own type back and nothing has to cast.
- **The interactor:**
  - **Who:** whoever does the reaching (`Interactor { position, facing, canEnterScenes }`). Each mode's system passes its own: the camera in `world_3d` (with its yaw), and the circle in `instance_3d` once the instance is fully open (`facing: null`, so it reaches all the way round). Only the world's camera can reach entrances.
  - **Ticks:** a tick runs only the mode it *started* in, and the new mode starts on the next one, so a press that changes mode (leaving the 2D scene) can't also interact.
- **The target:**
  - **Picking it:** every tick, the target is the nearest interactable within `INTERACT_RANGE` (2 units across the floor), and in front (within 45°) when the interactor has a facing.
  - **One target for both:** it's stored in `DiscreteState.interactTarget`. The prompt shows it and Interact acts on it, so the two can't disagree.
  - **Never stale:** it's cleared at the start of every tick and set again only by whichever interactor runs, so it's never left over from a mode that stopped running it.
- **Conversations are modal:**
  - **Open:** while `DiscreteState.activeSpeech` is set, `GameLoop` runs nothing else that tick. There's no time or day/night, no moving or looking, and no instance toggle; only the pause menu still opens.
  - **Close:** `ConversationSystem` handles the presses. Interact or Back closes a plain line. In a choice, Interact picks the selected answer and Back picks the last one. The closing tick returns early, so the same press can't open a new one.
  - **Time:** "time stopped" isn't a flag of its own. It's worked out from `activeSpeech`, so the two can't drift apart.
- **On screen:**
  - **Placement:** `GameLoop.render` places the speech bubble and the prompt over the NPC's head or the entrance (`position.y + size + 0.2`), using the frame's camera: `RenderSystem.pinToViewport` for the bubble, `projectToViewport` for the prompt.
  - **Hidden:** both hide while paused and in other modes. The prompt also hides while its target is behind the camera.
  - **Pinned:** the bubble never hides for being out of view. It sits on the screen edge nearest the speaker, because the player can't move or look until it closes. Core picks the edge; the overlay keeps the whole box on screen, since only it knows the size.
  - **Drawing:** each is handed to its platform overlay (`SpeechOverlay`, `PromptOverlay`) as plain data (`SpeechView`, `PromptView`), or `null` to hide it, sent once.
  - **Prompt label:** the platform chooses it from the last-used device. Core never knows which device is in use (I-1).

## Scene System

The 2D scene system (more TBD). Entered by answering Yes at an entrance in the 3D world, or from Pause → Debug → Enter 2D Scene. Either way `scene_2d_requested` names the scene, and `GameLoop` calls `Scene2DSystem.enter`, which only works from `world_3d`. The open door is the way out, back to where you stood.

- **The lane:** you walk along a ring (`INVESTIGATION_ROOM.ring`, 2400 units) and into depth (0 at the back, `depth` at the front). Walking off one end of the ring brings you round to the other. Into depth is slower than across (`SCENE_DEPTH_SPEED`, 0.65×).
- **Measuring along the ring:** always through `dx` and `wrapX` ([lane.ts](../src/core/lane.ts)), never by subtracting x values, which breaks at the seam. A scene with two ends instead of a ring is planned; that will be a change there, not in every caller.
- **Entering** puts you at the scene's spawn, facing its way, on every entry, not only the first.
- **Facing** changes only when you move sideways.
- **Interactables** are boxes on the lane. Shown ones are solid: you move one axis at a time, so you slide along them, and touching doesn't block. Hidden ones aren't drawn or solid.
- **Targeting:** the nearest shown interactable in front of you and in your part of the lane is the `interactTarget`, the same field NPCs use in 3D. The prompt shows over it.
- **States:** Interact runs the target's first state whose flags match. A state can set or clear flags, say a line, and run an action, in that order. That's how the key opens the door, and how the open door lets you out (`exit`, the only action so far). Every state has a line or an action, and the last one always matches, so Interact always does something. People are interactables too: someone to talk to is an item whose states only have lines.

### Measuring on the Ring

The 2D room has no ends: walk far enough one way and you're back where you started. So there are always two ways to get anywhere, and the game needs the shorter one. The examples use a ring 1,000 units long; the real room is longer.

![The same two spots are 980 apart on a flat line, but only 20 apart on a ring](ring-seam.svg)

Subtracting the two positions only knows about the line on the left. The key would look 980 away when it's right beside you: out of reach, and drawn far off screen. Two small functions in [lane.ts](../src/core/lane.ts) fix that.

**`wrapX` puts any position back on the ring.** It uses `%` twice because JavaScript keeps the minus sign: `-10 % 1000` is `-10`, not `990`.

| Step | 10 past the left end | Already on the ring |
|---|---|---|
| Start | -10 | 10 |
| `% ring`: within one lap | -10 | 10 |
| `+ ring`: never negative | 990 | 1010 |
| `% ring`: back under the ring's length | **990** | **10** |

**`dx` finds the short way.** It works out the forward distance, then checks it against half the ring. The two ways always add up to the whole ring, so if forward is more than half, backward must be less.

```mermaid
flowchart TD
    A["Subtract: key - you"] --> B["wrapX: how far is it<br/>if you only walk forward?"]
    B --> C{"More than<br/>half the ring?"}
    C -- "No (20)" --> D["Keep it: 20<br/>walk forward"]
    C -- "Yes (980)" --> E["Subtract the ring: 980 - 1000 = -20<br/>walk backward"]
```

| | You at 990, key at 10 | You at 10, key at 990 |
|---|---|---|
| Call | `dx(10, 990, 1000)` | `dx(990, 10, 1000)` |
| Subtract | -980 | 980 |
| Wrap: the forward distance | 20 | 980 |
| Over 500? | No, keep it | Yes, subtract 1000 |
| **Result** | **20**, walk forward | **-20**, walk backward |

The number is how far. The sign is which way.

## Menu System

`MenuSystem` (`src/core/menu/menuSystem.ts`) runs the start-up menu while the game mode is `main_menu`, and the pause menu while `DiscreteState.isPaused` is set. It owns which screen is open and which item is selected. It works only from input intent, so keyboard, controller and mouse all go through the same code.

- **Screens:**
  - **Main** (main → settings → accessibility): New Game, Continue, Load Game and Settings. Continue and Load stay disabled until the save system exists.
  - **Pause** (pause → settings → accessibility, and pause → quit confirm): Resume, Settings, Quit to Main Menu.
  - **Shared screens:** Settings and Accessibility are the same screens in both menus.
  - **Game Over:** its own root, with only Return to Title. Back and Menu do nothing there. See [Battle](battle.md#ending-a-fight).
- **Navigation:**
  - `navigate.y` moves the selection (+1 is up), wrapping around and skipping disabled items;
  - `interact` chooses the selected item;
  - `back` goes up one level to wherever the screen was opened from, with the item that opened it selected. The menu keeps a stack of the screens you came through, because Settings opens from both menus.
- **The pause menu:**
  - **Opening:** the menu button (`menu`: Escape or Start) during play sets `isPaused`. The game mode doesn't change, so Resume returns to the world, the instance or the 2D scene.
  - **While paused**, `GameLoop` runs only the menu: no movement, transitions or day/night. The instance toggle is ignored. Ambience and music keep playing.
  - **Closing:** Escape steps back one level, and at the Pause screen it resumes. Start closes the pause menu from any screen (Escape sends both `back` and `menu`, and `back` wins).
  - **Quit to Main Menu** asks first, with No selected. Yes publishes `quit_to_main_menu_requested`, and `GameLoop` resets to a fresh boot: new game state (the shared `GameState` object keeps its identity, its contents are replaced), the camera at the start with no render blending, the menu back on its first screen, and `game_mode_changed` to `main_menu`.
  - **Lost cursor:** on the web, losing the captured cursor during play (Escape, switching windows) also opens the pause menu, because browsers may not pass that Escape on to the page.
- **New Game:** sets `world_3d` and publishes `game_mode_changed`, using the same previous-mode pattern as the scene and instance systems.
- **The menu owns the tick:** in `main_menu` or while paused, `GameLoop.updateSimulation` runs only the menu and returns. So one press of interact can't confirm New Game and also reach the world, such as talking to an NPC standing in front of the camera.
- **Sound:** choosing an enabled item, or going back, plays `ui_menu_select` on the `ui` bus. Moving the selection and disabled items stay silent.
- **Settings rows:** Master/Music/Ambient/SFX/UI volume (steps of 10%), Mouse Sensitivity and Controller Sensitivity (0.2×–2×, steps of 0.1), Invert Mouse Y and Invert Controller Y, Battle Mode (Wait or Active), Render Scale, Window Size (native only), Fullscreen, then Accessibility and Back.
  - **Display rows depend on the platform:** the screens are built from `DisplayCapabilities`. Window Size is hidden on the web, and Fullscreen is grayed out where the browser won't allow it. The menu also redraws on any `settings_changed`, so the Fullscreen value stays true when Escape exits fullscreen. See [Rendering](rendering.md#display-size-and-resolution).
  - **Changing values:** ←/→, A/D, the D-pad or the `< >` arrows step a value, silently (the changing value is the feedback). Confirm flips a toggle, with the select sound, and does nothing on a slider.
  - **Effects:** every change publishes `settings_changed`. A volume change also publishes `audio_bus_volume_changed`.
- **Accessibility rows** (Settings → Accessibility):
  - **Reduced Motion:** instance and 2D scene transitions finish in one tick, and the camera levels at once instead of easing.
  - **Menu Text Size:** 1×, 1.5× or 2×, for menus, battles, the speech bubble and the interact prompt. Each gets it as `textScale` in its view. At bigger sizes, long titles wrap and long screens scroll. Render Scale doesn't change the size of menu text, only how sharp it is.
- **Long screens scroll:** a list that doesn't fit scrolls only as far as needed to keep the selection on screen, so hovering a visible row never moves the list.
- **Mouse:** the platform overlay hit-tests what it drew and sends `menuPointer { index, clicked, step? }`, never coordinates. Hover selects (disabled items included, they just can't be chosen), a click chooses, and `step` is for the `< >` arrows on value rows. It runs through the same code as keyboard and controller.
- **Drawing:** the menu never draws. It describes itself as a `MenuView` (title, items, selection, text scale), rebuilt only when something changes (M-1). `GameLoop.render` hands it to the platform's `MenuOverlay`, or `null` to hide it once the game starts.

## Navigation

- **[Index](INDEX.md)** - Project overview and documentation index
- **[Portability Rules](portability-rules.md)** - All portability enforcement rules and constraints
- **[Architecture](architecture.md)** - High-level architecture, design principles, and platform strategy
- **[Rendering](rendering.md)** - Rendering system, lighting, day/night cycle, and display size
- **[Events and State](events.md)** - The event bus, global state, and the event reference
- **[Audio](audio.md)** - Sounds, voices, mix buses, fades, ambience, music, and the web and stub backends
- **[Camera](camera.md)** - Camera system and mathematical formulas
- **[Battle](battle.md)** - Fights: starting one, turns and ATB, commands, the field and battle camera
- **[Controls](controls.md)** - Keyboard, mouse and controller bindings
- **[Data Formats](data-formats.md)** - Chunk, settings, and save data formats
- **[Project Structure](project-structure.md)** - Code organization and project structure
- **[Performance](performance.md)** - Code size and boot time on every commit: method, results, limits
- **[Porting Strategy](porting-strategy.md)** - Porting approach, learning path, and publishing
