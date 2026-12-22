# LocalNote — Performance Baseline (`PERFORMANCE_BASELINE.md`)

Date: 2026-12-22 (measured on macOS, Apple Silicon)

## Measured Build & Test Metrics
| Metric | Value |
| --- | --- |
| Frontend JS bundle (`dist/assets/index-B4kzZimm.js`) | `348.29 kB` (`102.38 kB` gzip) |
| Frontend CSS bundle (`dist/assets/index-uJ5lRYYQ.css`) | `62.13 kB` (`11.89 kB` gzip) |
| Frontend `index.html` | `0.47 kB` (`0.30 kB` gzip) |
| `npm run build` (`tsc --noEmit && vite build`) | `1.31s` |
| `cd src-tauri && cargo test` (12 unit tests) | `0.03s` |

## Not Yet Benchmarked (Pending Isolated Stress Dataset)
- 100 / 1,000 / 10,000 document SQLite & search latency benchmarks
- Cold & warm native macOS Tauri window startup time
- Live Ollama / LM Studio time-to-first-token (local runtimes currently offline)
