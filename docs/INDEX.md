# Project Codename: Smackhem

- First-Person Geometric Exploration Engine
- Web-First, Platform-Agnostic by Design

## Table of Contents

- [Overview](#overview)
- [Inspired by](#inspired-by)
- [Open source code available to the public](#open-source-code-available-to-the-public)
- [Private source code](#private-source-code)
- [The MVP Vision](#the-mvp-vision)
- [TBD / Next steps](#tbd--next-steps)
- [Navigation](#navigation)

## Overview

Smackhem is a first-person geometric exploration engine designed with portability in mind. The engine core is platform-agnostic, allowing for easy porting to desktop, console, and native platforms by swapping backends.

Clark, the current sole contributer, is a frontend software engineer first and has been working with Rust, Java, and C++ in his spare time. Trying to increase technical capabilities while diving into imposing and scary projects is the best place to fail and improve.

## Inspired by

Remember Drakkhen? On the Amiga? The Super Nintendo? It's one of the most confusing games to pick up! But we think there's something there. We're taking inspiration and trying to see what we can do with the old magic.

Initial code is being built off of Typescript with porting to C++ in-mind. Cross Code was built with the same, but learning from their pain points when they started programming Alabaster Dawn. Using WebGL to start, the dev is attempting to build an engine that should port directly over to C++ (or so the dev naively hopes).

Not all code examples in the documentation are 1:1 with how the code actually functions and should be considered from a conceptual standpoint. As the project rapidly evolves, so does the documentation. Some of the documentation may not be up to date, some may be stale.

## Open source code available to the public

- Dungeons and dragons-esque stat blocks
- Gear
- The open 3D map exploration
- The time of day
- Monster Fights
- Conversation(s)
- Random Encounter(s)
- Explorable instance(s)
- Shop(s) / Inn(s) / Shrine(s)
- Event Flags / Quest system

## Private source code

- OpenGL C++ engine
- OpenGL source code notes and expansions

## The MVP Vision

- Since this is our first venture into 3D game development, we've decided to go with only geometric shapes and black/white shades. We're going to pretend people will enjoy the demo so much that we're prepping the game with a rendering layer for console porting.
- The whole RPG experience, in geometric form!
- No plagiarism, only inspiration.
- The rounds have been cast out of geometromena, the angled ones rule supreme. Will our circles, ovals, spirals, and parabolics be able to end roundism once and for all? Or will the "cycle" continue, as round things tend to do.
- Day/Dusk/Night/Dawn cycle.
- Cheeky but appropriate humor. Dad jokes, math jokes, we're going to make it weird.
- The game is both 3D and 2D, ala Dragonview and Drakkhen. First person exploration in the main map, until combat or events, then party pops out and fights or has a conversation/investigates.
- NPC/Enemy/Party AI. Different than Drakkhen. Party will follow the hero, follow turn based commands, or follow set tactics in real time. Enemies/NPCs will do their own thing as set by the game logic.
- Enter an instance and be shown a 2D scene. If a dunny or explorable place, we can wobble/roll around. Otherwise only the scene.
- EASIER TO UNDERSTAND UI THAN DRAKKHEN. We aren't plagiarizing.
- Modern, and intuitive controls.
- Party character specific loot/gear/equipment.
- Group loot/money.
- Keep the demo's code into the open source wild, put up on itch.io, and try to get funding for a full game, or be able to assist other devs.

### TBD / Next steps

 We might transition into doing something more akin to Dragonview? Not sure, that's more complicated and having party AI do their own thing while following the leader seem's like a fine enough plan.

- Character creation.
- A plot.
- Spells: Simple A/B/C weakness strength spells, maybe a heal. Keeping it light for alpha.
- Strengthen/upgrade system involving math formulae?
- Accessibility options.
- (Stretch - probably won't happen) Port demo code to Godot, because "why not?". We're building for fun.

## Navigation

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
- **[Project Structure](project-structure.md)** - Code organization and project structure
- **[Porting Strategy](porting-strategy.md)** - Porting approach, learning path, and publishing
- **[Performance](performance.md)** - Code size and boot time on every commit: method, results, limits
