# Latest benchmark

Generated 2026-12-15T22:10:15.709Z by `pnpm bench`. Era: 2026-11-24 (the baseline run). Method and limits: [docs/performance.md](../../../docs/performance.md).

**Not comparable:** the reference `b58937d` measured 126.3 ms, 7.1 ms outside its range (112.3 ms–119.2 ms). These rows are kept, but don't compare them with the baseline.

The OS changed from Linux 7.0.0-42-generic to Linux 7.0.0-44-generic since the baseline. That doesn't stop a run; the reference check above shows whether it moved the numbers.

| Commit | Date | JS (brotli) | At startup | First draw (median) | IQR |
| --- | --- | --- | --- | --- | --- |
| `db023b5` 0.4.0 release with accessibility text-size ugrades piggybacked on | 2026-12-15 | 46.2 KB | 22.3 KB | 124.0 ms | 4.7 ms |
