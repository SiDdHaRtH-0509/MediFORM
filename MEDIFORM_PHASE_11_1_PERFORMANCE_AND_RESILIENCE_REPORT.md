# MediFORM — Phase 11.1 Performance and Resilience Report

**Date:** 2026-12-30

## 1. Deployed Staging Load Tests
- **Status:** **`BLOCKED`** — No isolated cloud staging environment is available; production (`mediform-backend.onrender.com`) was **never** load tested.

## 2. Reconciled Local Baseline (NOT Cloud Staging Latency)
From [phase11_benchmark.json](file:///c:/Users/clsid/MediForm/phase11_evidence/phase11_benchmark.json) (local Windows host, Node.js `v24.11.1`, single-node `mongodb-memory-server`, mixed 3-hospital clinical journeys):

| Concurrency | Requests | Throughput (RPS) | Errors | Duplicates | P50 / P95 / P99 (ms) | RSS (MB) |
|---|---|---|---|---|---|---|
| 5 | 60 | 57.0 | 0% | 0 | 67.22 / 184.92 / 266.59 | 97.5 → 112.4 |
| 10 | 60 | 125.5 | 0% | 0 | 66.33 / 157.10 / 180.06 | 112.4 → 116.0 |
| 25 | 100 | 161.8 | 0% | 0 | 132.21 / 234.00 / 239.89 | 116.0 → 131.9 |
| 50 | 100 | 169.2 | 0% | 0 | 243.10 / 515.84 / 551.95 | 131.9 → 155.8 |

## 3. Resilience Checks Performed
- **DB Disconnect (`task-890`):** `GET /api/health` returns `503 DEGRADED_DB` (**PASS**).
- **Offline Frontend Outage (`verify_offline_api.js`):** Fails closed with `NETWORK_UNAVAILABLE`, `operationState: 'FAILED'`, zero `localStorage` PHI writes, preserves `Idempotency-Key` on retry (**PASS**).
- **Unreachable SMTP (`task-890`):** Does not crash server; HTTP response omits `devOtp` (**PASS**, pending `P11.1-SEC-01` stdout log fix).
- **Cloud Pod Restart / Network Partition:** **`NOT TESTED`** (no cloud staging cluster).
