# MediFORM — Phase 11 Performance Benchmark Report

**Date:** 2026-12-30  
**Raw Evidence:** [phase11_benchmark.json](file:///c:/Users/clsid/MediForm/phase11_evidence/phase11_benchmark.json)  
**Infrastructure:** Local single-node Windows host, Node.js `v24.11.1`, ephemeral `mongodb-memory-server`.  
**Methodology:** Mixed realistic 3-hospital clinical journeys alternating `POST /api/transfers`, `POST /api/screenings`, `GET /api/transfers/history/recent`, `GET /api/referrals`, and `GET /api/monitoring/alerts` at `c = 5, 10, 25, 50`. **Note:** Synthetic local baseline — not production cloud latency.

## Results Summary
| Concurrency | Total Reqs | Wall (ms) | Throughput (RPS) | Error Rate | Duplicates | Overall P50 / P95 / P99 (ms) | RSS (MB) |
|---|---|---|---|---|---|---|---|
| **5** | 60 | 1,052 | 57.0 | **0%** | **0** | 67.22 / 184.92 / 266.59 | 97.5 → 112.4 |
| **10** | 60 | 478 | 125.5 | **0%** | **0** | 66.33 / 157.10 / 180.06 | 112.4 → 116.0 |
| **25** | 100 | 618 | 161.8 | **0%** | **0** | 132.21 / 234.00 / 239.89 | 116.0 → 131.9 |
| **50** | 100 | 591 | **169.2** | **0%** | **0** | 243.10 / 515.84 / 551.95 | 131.9 → 155.8 |

### Per-Operation P95 Latency (ms)
| Operation | c = 5 | c = 10 | c = 25 | c = 50 |
|---|---|---|---|---|
| `POST /api/transfers` | 266.59 | 161.39 | 235.33 | 515.84 |
| `POST /api/screenings` | 266.31 | 180.06 | 238.43 | 551.95 |
| `GET /api/transfers/history/recent` | 184.92 | 108.33 | 156.90 | 401.39 |
| `GET /api/referrals` | 168.73 | 82.71 | 137.63 | 311.82 |
| `GET /api/monitoring/alerts` | 235.12 | 101.21 | 170.28 | 351.29 |

**Frontend Bundle:** `2.73 MB` single Expo Web JS bundle (`1,966` modules). Code-splitting recommended before broad tablet/cellular rollout.
