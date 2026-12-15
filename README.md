# Smackhem

Geometric 3D/2D game engine wrapper

## Paradigms and Intent

3D/2D "game engine" inspired by Drakkhen's exploration and Crosscode's use of web technologies. Since that's what I'm comfortable with, I figure it's the best first-step into putting a game I'm proud of up for other people to play. Working with 2D/3D paradigms mainly for fun and learning.

- Using Github issues as tasks (showcasing project management)
- I did and am using a variety of AI services
  - AI was very useful for spiking and deciding for and against trade-offs. Inconsistent with writing and improving code
  - AI causes more problems than solutions without a human quality bottleneck. Absolutely have to understand every line of code and the why. It is never worth allowing all the hard work and repetition to go to others when you're the one who wants to get good at doing it
  - Cursor Pro (Short moment)
  - Gemini and Antigravity for code assist
  - ChatGPT
  - Claude Code
- Design document is the bread and butter of this project. For me, everything becomes easier when I write a design doc and keep it up to date
- I didn't know what Claude's AI skills were, but up-to-date documentation worked well as them. Setting my initial constraints and guiding star held me accountable

As this is hosted publicly, it's a hobby project.

It's been over 5 years of studying 3D. I can now say I've "put a pin" on quaternions.

## Project layout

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
2. Typescript - Language of choice
3. Vite - Building/Bundling
4. Vitest - Unit testing
5. ESLint/AirBnB - Linting and formatting
6. Node.js/pnpm - Package management
7. JSON - Map/Chunk/Asset metadata
8. Math - Custom Vec2/Vec3/Mat4
9. Target Platforms - Web -> Desktop -> Console(future)
10. Aseprite - Sprite creation
11. Vorbis - Open source audio file extension with amazing compression
12. [Documentation Overview](docs/INDEX.md)

## How to run? (Web)

Expect a blank field, without sounds, and with potential errors. Some public assets may be required. You have the ingredients, bake a pie with your own impressive creativity. If you don't understand the idiom, maybe find someone technical and creative, instead.

- Install dependencies (node/pnpm)
- `$ pnpm install && pnpm dev:web`
- Debug and run via browser. The game fills the window and boots into a start-up menu: arrow keys or WASD to move, Enter to choose. See [Controls](docs/controls.md)
- There are assets not included
  - To add collision/field objects, create chunk JSON files in `public/chunks/`. See [Data Formats](docs/data-formats.md) for chunk file format and naming conventions
  - Sprites go in `public/assets/images/`, named by asset ID: `circle_sleep_1.png` for the player, plus whatever `sprite` IDs your chunk files use (e.g. `evil_circle_idle_1.png`). Any square png works, see [Sprite Art](docs/rendering.md#sprite-art)
  - Audio will not function without matching xyz file-names and audioIds, following the event bus' conventions. Expected files in `public/assets/audio/`: `ambient_day.ogg`, `ambient_night.ogg`, `music_field.ogg`, `music_field_night.ogg`, `music_scene.ogg`, `music_battle.ogg`, `music_game_over.ogg`, `sfx_battle_start.ogg`, `sfx_hit.ogg`, `sfx_defeated.ogg` and `ui_menu_select.ogg` ([what plays them](docs/audio.md#sounds-and-files)). All are placeholders and subject to change. Missing ones are logged and the game runs without them
