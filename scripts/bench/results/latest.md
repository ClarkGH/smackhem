# Latest benchmark

Generated 2026-12-14T17:37:19.668Z by `pnpm bench`. Era: 2026-11-24 (the baseline run). Method and limits: [docs/performance.md](../../../docs/performance.md).

**Not comparable:** the reference `b58937d` measured 120.1 ms, 0.9 ms outside its range (112.3 ms–119.2 ms). These rows are kept, but don't compare them with the baseline.

The OS changed from Linux 7.0.0-42-generic to Linux 7.0.0-44-generic since the baseline. That doesn't stop a run; the reference check above shows whether it moved the numbers.

| Commit | Date | JS (brotli) | At startup | First draw (median) | IQR |
| --- | --- | --- | --- | --- | --- |
| `4d3fb54` Performance analysis and evidence  (I recommend not adding CSVs to  a production git repository to show these off) | 2026-11-25 | 42.4 KB | 19.4 KB | 117.6 ms | 10.2 ms |
| `b2f00c4` Tech debt and toolchain updates | 2026-11-25 | 42.4 KB | 19.4 KB | 120.9 ms | 8.5 ms |
| `f22d633` Double draw bug fixed, I don't see the jitter issue on chunking now. | 2026-11-27 | 42.4 KB | 19.4 KB | 119.8 ms | 7.8 ms |
| `c9fee7d` Performance timed job and scripts | 2026-11-27 | 42.4 KB | 19.4 KB | 120.1 ms | 7.5 ms |
| `8a5d394` remove auto bench service | 2026-11-27 | 42.4 KB | 19.4 KB | 120.2 ms | 13.7 ms |
| `fb696cc` More prototypes to hammer my head on | 2026-12-08 | 42.4 KB | 19.4 KB | 118.4 ms | 6.1 ms |
| `f2e3f3f` battle depth prototype | 2026-12-08 | 42.4 KB | 19.4 KB | 118.9 ms | 10.7 ms |
| `b4f4ad1` Preload ambient beds, update docs | 2026-12-13 | 42.3 KB | 19.3 KB | 118.5 ms | 8.0 ms |
| `77682c7` clarify documentation | 2026-12-13 | 42.3 KB | 19.3 KB | 119.5 ms | 10.6 ms |
| `b43ce34` Update rendering docs | 2026-12-13 | 42.3 KB | 19.3 KB | 119.4 ms | 3.9 ms |
| `675fa5a` updated portability rules | 2026-12-13 | 42.3 KB | 19.3 KB | 117.2 ms | 9.8 ms |
| `eadfeac` Houskeeping docs | 2026-12-13 | 42.3 KB | 19.3 KB | 121.2 ms | 6.0 ms |
| `dd031a4` add more documentation clarity | 2026-12-13 | 42.3 KB | 19.3 KB | 125.4 ms | 10.0 ms |
| `d44f7cf` Chunk out architecture in plan for wasm | 2026-12-13 | 42.3 KB | 19.3 KB | 119.7 ms | 9.6 ms |
| `a711c0e` add debug spikes to docs | 2026-12-13 | 42.3 KB | 19.3 KB | 120.1 ms | 7.6 ms |
| `d7c1ece` debug hud prototype | 2026-12-13 | 42.3 KB | 19.3 KB | 118.8 ms | 4.6 ms |
| `37ab04b` add debug overlay seams | 2026-12-13 | 42.3 KB | 19.3 KB | 118.7 ms | 9.0 ms |
| `de88f28` refactor overlay to work off of core and the game mode | 2026-12-14 | 41.4 KB | 18.4 KB | 120.9 ms | 8.8 ms |
| `cc96b6c` add frame rate and shadow casting to debug | 2026-12-14 | 41.5 KB | 18.5 KB | 117.6 ms | 5.3 ms |
| `97b8739` add chunks loaded to debug hud | 2026-12-14 | 41.5 KB | 18.5 KB | 118.3 ms | 10.4 ms |
| `612ea0b` steppable HUD | 2026-12-14 | 41.7 KB | 18.8 KB | 124.7 ms | 6.5 ms |
