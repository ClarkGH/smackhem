# Smackhem

Smackhem is a small 3D world made of simple shapes that you can play in a web browser, built on its own game engine, from scratch, with no Unity or Unreal. Walk around through day and night, pick a fight with a suspiciously familiar circle (hey... is that a goatee?), or step through a door into a 2D room and find the key to get back out.

## Paradigms and Intent

A 3D/2D "game engine" inspired by Drakkhen's exploration and CrossCode's use of web technologies. Since that's what I'm comfortable with, I figure it's the best first step toward putting a game I'm proud of up for other people to play. Working with 2D/3D paradigms mainly for fun and learning.

- Using GitHub issues as tasks (showcasing project management)
- I have used, and still use, a variety of AI services
  - Pre-October 2026, AI was very useful for spiking and deciding for and against trade-offs, but inconsistent with writing and improving code. I wrote most of it until I didn't.
  - AI initially caused more problems than solutions, especially without a human quality bottleneck. I have to understand every line of code and the why, or I'm not going to be proud of the work.
  - It is not worth allowing all the hard work and repetition to go to others when you're the one who wants to get good at doing it.
  - Cursor Pro (short moment)
  - Gemini and Antigravity for code assist
  - ChatGPT
  - Claude Code
  - My engine dev friend, who is basically a robot (I can call him that, you can't)
  - As of 12/16/2026, Claude writes most of the code, including the interfaces. That only works because the rules, docs, and tests came first. I decide what gets built, review it, and explain each piece back before moving on. See [LEARNING.md](docs/LEARNING.md).
- The design document is the bread and butter of this project. For me, everything becomes easier when I write a design doc and keep it up to date.
- I didn't know what Claude's AI skills were, but up-to-date documentation worked well in their place. Setting my initial constraints and guiding star held me accountable.

As this is hosted publicly, it's a hobby project.

It's been over five years of studying 3D. I can now say I've "put a pin" on quaternions.

## Project Layout

```text
/smackhem
├─ /dist             # build output
├─ /node_modules
├─ /src
│  ├─ main.ts        # entrypoint
│  ├─ core/          # engine core systems (camera, collision, gameLoop, world, etc.)
│  ├─ platforms/     # platform specific code (web, stub, cpu)
│  ├─ services/      # service interfaces (renderer, input, clock, audio, storage, chunkSource, etc.)
│  └─ types/         # common types
├─ /public           # static assets
│  ├─ chunks/        # chunk JSON files (offset-based naming: 10000_10000.json)
│  └─ assets/
│     ├─ images/     # Textures
│     └─ audio/      # Audio files (audio_id naming, id designates purpose)
├─ /scripts          # utility scripts
├─ /docs             # project documentation
├─ package.json
├─ tsconfig.json
└─ vite.config.mts
```

## Tech Stack

Minimalism is key, following YAGNI principles.

1. WebGL 2.0/HTML5 - Web-based engine for 3D model rendering
2. TypeScript - Language of choice
3. Vite - Building/Bundling
4. Vitest - Unit testing
5. ESLint/Airbnb - Linting and formatting
6. Node.js/pnpm - Package management
7. JSON - Map/Chunk/Asset metadata
8. Math - Custom Vec2/Vec3/Mat4
9. Target Platforms - Web -> Desktop -> Console (future)
10. Aseprite - Sprite creation
11. Vorbis - Open-source audio format with amazing compression
12. [Documentation Overview](docs/INDEX.md)

## How to Run (Web)

Expect a blank field, no sounds, and potential errors. Some public assets may be required. You have the ingredients; bake a pie with your own impressive creativity. If you don't understand the idiom, maybe find someone technical and creative instead.

- Install dependencies (node/pnpm)
- `$ pnpm install && pnpm dev:web`
- Debug and run via the browser. The game fills the window and boots into a start-up menu: arrow keys or WASD to move, Enter to choose. See [Controls](docs/controls.md).
- Some assets are not included:
  - To add collision/field objects, create chunk JSON files in `public/chunks/`. See [Data Formats](docs/data-formats.md) for chunk file format and naming conventions.
  - Sprites go in `public/assets/images/`, named by asset ID: `circle_sleep_1.png` for the player, plus whatever `sprite` IDs your chunk files use (e.g. `evil_circle_idle_1.png`). Any square PNG works; see [Sprite Art](docs/rendering.md#sprite-art).
  - Audio will not function without matching file names and audio IDs, following the event bus's conventions. Expected files in `public/assets/audio/`: `ambient_day.ogg`, `ambient_night.ogg`, `music_field.ogg`, `music_field_night.ogg`, `music_scene.ogg`, `music_battle.ogg`, `music_game_over.ogg`, `sfx_battle_start.ogg`, `sfx_hit.ogg`, `sfx_defeated.ogg`, and `ui_menu_select.ogg` ([what plays them](docs/audio.md#sounds-and-files)). All are placeholders and subject to change. Missing ones are logged, and the game runs without them.
