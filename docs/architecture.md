# Architecture

How Smackhem is put together, and how it gets from a TypeScript web game to native C++. Core logic never touches the platform, so the browser is one backend among several. The port to C++ moves the core over step by step while the game keeps working.

## Table of Contents

- [Design Principles](#smackhem-design-principles)
  - [Core Goal (Re-Stated)](#core-goal-re-stated)
  - [Design Principles (Non-Negotiable)](#design-principles-non-negotiable)
  - [Platform Strategy](#platform-strategy)
  - [Porting to C++](#porting-to-c)
  - [What Keeps the Port Straightforward](#what-keeps-the-port-straightforward)
- [High-Level Architecture](#high-level-architecture)
- [Core Systems](#core-systems)
  - [Game Loop (Fixed Step)](#game-loop-fixed-step)
- [Navigation](#navigation)

## "Smackhem" Design Principles

### Core Goal (Re-Stated)

Build a small, deterministic 3D exploration engine that:

- Runs in the browser using WebGL + TypeScript
- Feels good to move around in first-person
- Supports a visible party (size TBD)
- Streams a simple geometric world in chunks
- Can later "snap" onto other platforms by swapping backends

This is engine scaffolding, not content.

Rules exist to prevent over-engineering and painting the project's freedom of development into a proverbial corner. Some rules may be bent intentionally. The naive approach will be corrected progressively.

### Design Principles (Non-Negotiable)

These principles exist only to protect portability:

1. Rendering is a service, not a dependency
2. Input is intent, not hardware
3. Simulation is deterministic
4. World data is pure data
5. WebGL is one backend, not the engine

If pending code violates these, it doesn't merge.

### Platform Strategy

| When | What |
|---|---|
| Today | TypeScript + WebGL2, in the browser |
| Next | The bridge: a few systems move to C++, called from the TS game through WebAssembly |
| Later | Core all in C++, owning the main loop. One codebase builds for the browser (Wasm) and as native downloads |
| After that | Older systems, where possible |

Rule:
The engine source should not know or care what GPU or input device exists.

### Porting to C++

**Why C++:** native builds and older systems need native code. Speed is a side benefit, not the goal.

1. **The bridge.** Stars, clouds, then the sky palette move to C++ first. The TS game calls them through WebAssembly, and a parity test runs both versions on the same inputs. *Why:* it teaches the TS↔C++ boundary on small, pure systems while the game keeps running.
2. **The straight port.** Once the TS is frozen, the rest is ported to C++ directly, checked against test data the TS version records. *Why:* bridging every system would mean pulling features out of TS while polish is still changing them. C++ never takes polish time.
3. **The flip.** The main loop moves into C++. The bridge goes away, because no TS is left to call.

**What we're not doing:** keeping TS logic over a native renderer for good, or embedding a JS engine on consoles. *Why:* two languages for good means paying the boundary's costs and rules forever, and many platforms can't run JS.

### What Keeps the Port Straightforward

Today's TS is written so it translates to C++ line by line.

| Constraint | Rule | Why it helps the port |
|---|---|---|
| N-1 | Service interfaces take primitives, flat structs and opaque handles. No callbacks or closures | They map to a C-shaped API and can cross the bridge |
| N-2 | Data is plain: matrices are 16 numbers, vectors are `{x, y, z}`, no class instances | It copies across the boundary, and becomes plain C++ structs |
| N-3 | Core never knows which backend it's running on | The same core runs over WebGL, Wasm or native |
| N-4 | Backends make meshes; core gets an opaque handle | Each renderer builds meshes its own way |
| N-5 | Core assumes nothing about memory layout | Garbage-collected TS and manually managed C++ both work |
| N-6 | The renderer owns its GPU state (shaders, buffers, lifetimes) | Swapping renderers never touches core |

Allocation rules are M-1 to M-3 in [Portability Rules](portability-rules.md).

#### Avoid God Objects

God objects add layers of complexity that grow harder and harder to decouple as you progress.

## High-Level Architecture

```text
┌──────────────────────────┐
│        Game Loop         │
├──────────────────────────┤
│  World / Party / Camera  │
├──────────────────────────┤
│   Systems (Logic Only)   │
├──────────────────────────┤
│  Render / Input / Audio  │  ← swappable
├──────────────────────────┤
│   Platform Backends      │
└──────────────────────────┘
```

- Input systems should:
  - Translate hardware → intent
  - Not know about simulation or world state

- OS / Browser events
  - → platform input (web)
  - → core input
  - → simulation / camera update
  - → render
  - → reset transient input

## Core Systems

### Game Loop (Fixed Step)

Console-safe, deterministic. Acts as an "orchestrator". There is currently some logic in the GameLoop that can be removed, we will wait for more patterns to emerge before doing so, as we need to add features, or we'll live in refactor hell forever.

Conceptual example:
```typescript
while (accumulator >= FIXED_DT) {
  input.update();
  world.update(FIXED_DT);
  party.update(FIXED_DT);
  camera.update(FIXED_DT);
  accumulator -= FIXED_DT;
}

renderer.render(world, party, camera);
```

- Fixed timestep (e.g. 60Hz)
- Rendering interpolates
- No logic in render
- Coordinates, does not own

### Game State

Console-safe and deterministic data, which effects logic. Think of it as "sheet music" for the orchestrator and musicians.

### Event Bus

Notification and decoupling mechanism. Think of the orchestrator waving his hands and the musicians responding with music at his beat/tempo.

### Scene Systems

Scene simulation and transition ownership. Think of all subsystems as musicians.

### Instance Systems

Instance simulation and transition ownership.

### Environment Systems

World/environment temporal behavior. 

### Render Systems

Rendering orchestration

### World Systems

World/chunk/static collision ownership

## Navigation

- **[Index](INDEX.md)** - Project overview and documentation index
- **[Portability Rules](portability-rules.md)** - All portability enforcement rules and constraints
- **[Rendering](rendering.md)** - Rendering system, lighting, day/night cycle, and display size
- **[Events and State](events.md)** - The event bus, global state, and the event reference
- **[Audio](audio.md)** - Sounds, voices, mix buses, fades, ambience, music, and the web and stub backends
- **[Camera](camera.md)** - Camera system and mathematical formulas
- **[Systems](systems.md)** - World, party, input, collision, geometry, and menu systems
- **[Battle](battle.md)** - Fights: starting one, turns and ATB, commands, the field and battle camera
- **[Controls](controls.md)** - Keyboard, mouse and controller bindings
- **[Data Formats](data-formats.md)** - Chunk, settings, and save data formats
- **[Project Structure](project-structure.md)** - Code organization and project structure
- **[Performance](performance.md)** - Code size and boot time on every commit: method, results, limits
- **[Porting Strategy](porting-strategy.md)** - Porting approach, learning path, and publishing
