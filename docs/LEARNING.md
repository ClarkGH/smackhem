# Lessons Learned

Purpose of this document is to log the things learned in the process of building this project.

## How this relates to the wild world of sports

I'm a floor cleaning robot, bumping into walls, and I learn. I'm confident enough now to know that it doesn't matter what your side project is as long as you learn from it, and you can relate it to your career. Through learning frustrations, remember grace, forgive yourself, do better.

My pattern:

Practice -> Learn -> Forget -> Get Frustrated -> Practice -> Relearn -> Forget -> Intuit Patterns

It's important that I stay flexible, as the world changes so must I. Learned helplessness is the enemy. If people have no confidence in you, do not lose confidence in yourself.

Every line of code I write, every design document I plan, relates back to software engineering en totale. The paradigms may shift, but the logic is almost always the same. With puzzle pieces, I build things I think are cool. Design patterns emerge, and a deeper understanding of the root of our technology builds.

We live in a world where trade-offs are forgotten and elitisms become rule. People forget the why of doing things and just do them because they are rules. If I'm not learning, planning, or thoughtfully building something out... and it looks like cursor's doing all the work... that's extremely bad.

Everything you do, mindfully, builds pattern recognition. Read, ask questions, get lost, and hit the wall.

## Roadblocks / Lessons

1. 3D Camera rotation.
   - Getting the yaw/pitch to accurately change was a hurdle
   - Mismatching formulae and misunderstanding where the problem was took a lot of trial and error to debug. Think more practice should be done with the formulae, but for a first engine... Just using them correctly is good enough
2. Meshing and Lighting.
   - Remembering mesh direction in lighting is a key lesson learned
   - Shaders were mismatched with the way the vertices and faces were wrapping
   - Debugging was difficult, cursor's debug mode was minutely helpful, but killed performance and my memory. Don't think I'll rely on it
3. Moon light was snapping and "overpowering" sunlight.
   - The issue came from me trying to treat two different light sources as a singular one
   - To fix we blended the colors and added a band to give the sunset and sunrise some depth
   - Currently it looks like there are still some inversions here and there on sunset (closer to the sun setting is darker than further away, which is strange). Overall it's better than it was
   - 2D lighting had a different issue. The sprite has been updated to change color based on time of day. Same light pattern we used for blending with the meshes. Since the quad is standing upright and facing us, and not straight down like the plane, we needed the normalized vector in the drawn quad
4. Chunking. Seeded procedural generation being used first, before static files... was an incredibly helpful decision! I didn't make it, I think Gemini and ChatGPT did while I was researching and just ran with it. It made stubbing so much faster. If I make another engine I'll do it again
5. Sun and Moon. Moon and Sun confused me. I should not have built both at the same time while over-relying on cursor. It's a slippery slope. Removing the moon and slowly debugging just the sun after 2 days. Came back almost half a year later and it still took a while to fix.
6. Proteus Rabbit-hole
   - Proteus was a big inspiration
   - All it has are a height field function, a sky state, a global lighting function, a handful of instance rules, and a renderer that draws up meshes, quads, and the sky
7. Cursor/Claude conflate 2D and 3D classes
   - At some point, I started confusing Cursor. Will need to review and re-organize... but I'm not sure if it's cursor's fault. We've entered territory where my application is becoming it's own unique beast, and the web scraper doesn't or didn't fully understand visual concepts well. I don't blame it for not reading my mind
   - Claude's way faster and has improved drastically since I started this project. I'm not running into the same problems I was a year ago. My workflow has sped up to the point where I have to slow down and spend days or weeks reviewing what the agents are telling me.
   - Claude's prototypes in html are more than helpful. Brainstorming a basic combat UI took a few hours, then we had a workable concept within an hour. I didn't do much other than nitpick and offer suggestions and solutions. There's more to revisit, but check out [the party panel](https://github.com/ClarkGH/smackhem/blob/main/docs/prototypes/party-panel.html) prototype for combat. Simplifying/finangling from a chatGPT concept into what Claude and I had built out let to a neat workable system. ![Our first spiked prototype](battle-prototype.png)
8. Nvidia driver updates may break webGL if you don't restart your computer. I learned this the hard way. Thought I broke my app.
9. Adhoc Versioning
   - There was no reason to introduce versioning to non-production hobby code. Planning what 0.X.0 would contain was a naive idea. We probably could have just jumped straight to 0.8.0 once we had something alpha-ready. I feel like I limited my freedom.
   - For ACTUAL X.X.X versioning in the wild. Major.Minor.Patch
      - Major: Big Breaking changes, the whole application architecture has had massive changes to the point where it's working vastly differently
      - Minor: Potentially breaking changes, major features have been added
      - Patch: Bugfix, minor features 
   - 0.3.1 wouldn't be considered a patch in a professional scenario. Probably opening myself up for mockery by doing things this way, but who cares? The lessons are logged and the learning is good. If a version denotes something important, and there's valuable insights, logging it in the wiki will help other developers see the thought process. Especially for something that's in essence a 'solo hackathon project'
10. Audio systems
   - Everytime I think "x was the hard part, y will be so much more fun", I end up being completely wrong. Sound is an instance of this
   - I wanted to implement an MPSC queue, but that's not something possible for Javascript without overbloating the project with uneccesary service workers
   - Programming a pseudo MPSC queue with async javascript is a headache. The web concepts will not translate to c++, but they're good to know
   - I had to learn what a ramp was to understand a fade better. The whole audio system is a massive mind-blender that has added more jello-ification. I firmly believe that anyone who creates a game engine can program anything, except for in Rust... Anyhow, we'll figure out Slerps at some point in the future when we want 3D rotations.

## Patterns / Paradigms

1. Nitty gritty formula exploration
2. Design principles for memory and performance
   - I've known this, but it's best to get this written. This should be a given for anyone with a CS degree, but sometimes you SHOULD mutates objects/arrays instead of doing the crazy bloated React dev crap. React does React things, Vue does Vue things, do not extrapolate FE rules onto all Javascript code
3. Cursor's ask mode was extremely helpful for brainstorming
4. Vector and Matrix math
   - Matrix multiplication is common in SE, using it is strength-building
   - Vector based logic is going to be the new HOT thing with RAGs and etc
5. Lots of 3D engine principles and words I didn't know I had to learn
6. Everything started with Typescript, which is a typed language. I'm working with Java and C++ at times as well, so this just bleeds more into pattern recognition
7. Just because cursor recommends something doesn't mean you should let it code it out. Stay in ask mode until the context is all there. Go to plan mode if you don't know what you're doing. Only use agent mode when confident
8. Forgetting code is natural, intuiting where to go is a better skill than remembering rigid rulesets.
   - I used to get frustrated due to personal elitisms gained from listening to elitists. I have "repented"
   - I just shoved in AirBNB's styleguide instead of building my own, took some changing as some patterns were more memory efficient and AirBnB set them for React/Vue. My belief that, knowing to say "hell no" to the linter, then overriding rules with why is strengthened
   - Best advice: FIND THE TRADEOFFS, DON'T DO THINGS BECAUSE OF RIGID PATTERNS. BREAK PATTERNS WITH EXPLICIT REASON
9. Versioning the json map chunk files was a phenomenally prescient decision. I don't remember if I made it intentionally or it was recommended by an agent. Either way, it's already evolving pre-alpha and it's going to make migrating easier.
   - E.G. Version 1 had bounds set in the file, that is now determined in-code. We may have non-traversable chunk-pieces in the future, but the initial establishing hard coded ones was a naive plan.
10. Refactors can happen early or later, but there's no problem with repeating yourself as differing patterns emerge. Overthinking and future proofing generally leads to painting yourself in a corner though, so it's a slippery slope. Architectural problems from naive decisions gradually reveal themselves as progression occurs. There's a lot to clean up, but we're not close to MVP, tech debt has limited importance and should only be followed up on when its an unavoidable stumbling block for work we're actively looking into.
   - E.G. Renderer originally controlled its own collision. Since the chunk controls rendering, and rendering won't always determine collision, we've split them out. While not an easy refactor, it would have been much harder down the line. This could have easily led to a rabbit hole with more gradual improvements that bloated up the current PR. We skipped 
   - E.G. Renderer originally held debug wireframes, at some point the debug feature-set will be removed when we get to alpha. Minor lift now for less work later.
   - E.G. The 0.3.1 gameloop is controlling too many things and is growing, there's no reason to pull and refactor it until we have a more clear understanding of what the whole of the engine will form into. Right now it's amorphous and the criteria is a moving target. Makes no sense to slow down to write unit tests as a result either (which is why we're more focused on portability smoke tests for now).
   - E.G. The 0.4.0 gameloop refactor was a hell of a lot of work with no noticeable detriments. Is it better? It's at least more readable and is following the architectural idea of being a composer. Refactors are just nitty gritty boring work, but I'd rather do a straight-forward and hairy refactor than over-engineer early on. I do see a few bugs, but nothing I'm complaining about.

## 0.4.0 moratorium

### Lessons reinforced

1. **Ticks vs Frames** 📸: [Inputs](systems.md#input-system-console-ready) should happen no matter what, but how we queue them and clearing the queue is something to be mindful of.

2. **[Events and the bus](events.md)** 🚌: Building out the events, the bus, and the actions, was one of the first steps to getting the [audio system](audio.md) built out. I spiked, ran into walls that required another spike, made the wrong decision that events should change state and was corrected on the design choice.. **big learning from big mistakes.** A listener in the game loop was changing the state, which is an [anti pattern](events.md#why-events-dont-change-state).
   - There was a bug with events running on FPS instead of per tick. **Moving events to [per tick](events.md#how-it-runs-today) is the way.** The FPS mismatching the TPS was a concern and did cause a problem where a slow frame could run two ticks and the second tick would run before the first tick's events were handled.

3. **[Game modes](architecture.md#game-loop-fixed-step)** 🎮 have been separated to separate concerns. Mode changes won't act in the same tick.

4. We're using **[a ring](systems.md#measuring-on-the-ring)** 💍 for the first 2D map. The map will loop full circle like a Flintstones walking reel. E.g., if you're at x pos 990, and you want to get to 10, instead of 980 meters **you can walk 20 in the other direction.**

5. **[JRPG Battles](battle.md)** ⚔️: We have event flags and state now. We remember when an [enemy is defeated](battle.md#ending-a-fight). **We don't delete, we flag.** I initially planned this for later, thinking that we would have quests and events tied to the flag. I was advised and learned that it was immediately needed. Since enemies come from [chunk data](systems.md#chunk-streaming), unchunked enemies would respawn.

6. **[Active vs Wait](battle.md#atb-who-goes-next)** ⏳: Built out wait first, but that caused problems for active down the line. For active, on open menu, the ATB bar would move and the attacks would be queued vs a true active battle system. **The menu is now ignored by other combatants on turn ready.**

7. **[Audio](audio.md#fades)** 🔊: I learned what ramping was and why. We want to **gradually change the volume to prevent sudden audible clicks.**

8. **What can I rebuild without cheating** 🧠? Without looking anything up, I can reliably build out the ring logic, a double buffered event queue, and wait JRPG combat. Active and how it works differently was resolved and learned, but forgotten. Audio systems and other more complex systems I've built out make sense from a design standpoint, but there are mechanical weak spots that I'll need to review and re-document in my own words. (Which is why we're doing this moratorium, to find weak spots and learn).

   Here's the ring logic:

   ```typescript
   export const wrapX = (x: number, ring: number): number => ((x % ring) + ring) % ring;
   ```

   ```typescript
   export const dx = (a: number, b: number, ring: number): number => {
       const ahead = wrapX(a - b, ring);
       return ahead > ring / 2 ? ahead - ring : ahead;
   };
   ```

   

9. **What would I skip if I had half the time** ⏭️? Half of the sound build-out would be chopped up, we wouldn't focus on 3D gameplay at all, and would solely focus on the 2D section. That alone would speed up development time tremendously.

10. **What will I do differently in 0.5.0** 🦄? Having [prototypes](prototypes/) being the gameplay testing scenarios for PM work is better than building the game out, and that's been a massive ramp-up in productivity alone. I think I would LIKE the architecture to be solid AF, but that's subjective to a large degree. Keeping the gameloop from being a [god object](architecture.md#avoid-god-objects) is the biggest concern, then breaking down the [WebGL code](rendering.md#webgl-implementation) for our upcoming C++ transition. Claude is now going to be writing seam additions.
   - Moratoriums per major feature set are now required to slow down, review, ask questions, write down what was learned, and grasp the mechanics clearly vs just understanding the design.

   - With moratoriums come a checklist of every major feature in both design and mechanics to review. We'll review what we've done, conceptually, in-documentation and in-code. We'll update documentation as needed. The checklist will remain, but the knowledge will change just as the architecture has.

11. **Held keys** ⌨️: There's logic built to prevent keypresses from hanging forever. The browser was resending keypresses, so one press kept acting. **The [game loop](architecture.md#game-loop-fixed-step) will hold a pending keypress until the next tick.**

### Other topics

- **[Chunks](systems.md#chunk-streaming)** 🧩: **Chunks will vanish as we walk far enough away, and will load as we walk in.** Chunking has caused some visual defects in the past, and fixing the double draw defect seems to have resolved (for now).

- **[Room items](systems.md#scene-system)** 📦: State system allows for us to handle in-game logic with flags. **A flag is just a boolean value in-memory.** Very standard stuff in game dev. Using actions, we change the flags via state, and allow for game logic like our locked door to function.

- **[Shadows](rendering.md#shadows)** 👾: We have dual lighting in now, with different lighting methods but light directions. There's a shadow map drawn. If the sun is directly above you, you don't see your shadow. This is because the sun sees you (it likes to watch, it's creepy like that). **The sun will light everything it can see, shade what it can't.** Per frame we draw the world from the sun's position and save how far away the sun is from everything in the world and shade accordingly. The moon does this at night. 2D lighting is just simple striped shadows that lean from the light source.

- **[Text size](systems.md#menu-system)** 🆒: The accessibility text size scaling didn't affect message bubbles or their text, nor the action. Kinda silly. We had to tie it in.

- **[Tests](../src/core/chunkLoader.spec.ts)** 📝: Tests save the day, they broke when I added new features, as they should. **Dec 15, 2026, tests found four bugs unseen.** One empty null entry threw away whole chunks, character positions weren't typed strongly, a shape could have mathematically impossible sizes, and shapes of unknown types would disappear.

- **Pace** 🏃: A lot of coding was done quickly, but this was done after slow planning and prototyping. **Fast prototypes, slow and methodical architecting, fast building.** Get big brain reviews and reiterate. My understanding on the mechanics of the code lagged, the speed forces me to take a break from coding and pushing up major features now.

- I know people laugh at people who let Claude write code for them, don't care, they don't understand the level of where things are at. **Claude makes mistakes, I make mistakes, but we don't rush** 🐢 for that very reason.

- I still do dev architecture 📐 and am focusing more on that after building the raw trash out myself. **Setting rules through failure has been a massive benefit.** Prototyping first, then breaking down the nitty gritty is a necessity or I don't know WTF is going on. This way I can focus on ACTUALLY writing / learning C++ myself in the meanwhile. Big mental wins, but also big loss in mechanical keep-up speed.

- We're going to do a moratorium per major feature as a result of everything. **I need to be able to explain and understand what I'm doing or I'm vibing.** I can't vibe, I need to make sure the trade-offs are always known, even if I can't see them all... I have friends who're experienced in engine work.
