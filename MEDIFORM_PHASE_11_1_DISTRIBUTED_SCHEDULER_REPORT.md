# MediFORM — Phase 11.1 Distributed Scheduler Report

**Date:** 2026-12-30 | **Evidence:** [phase11_1_checks.json](file:///c:/Users/clsid/MediForm/phase11_evidence/phase11_1_checks.json)

## 1. Verification Scope Distinction
- **Cloud Multi-Instance Deployment:** **`BLOCKED`** (no cloud staging replicas available; `backend/render.yaml` does not specify `numInstances: 2`).
- **Independent Local 2-Process OS-Level Verification:** **`PARTIAL PASS`** (two genuinely separate OS Node.js child processes competing against a shared ephemeral TCP `MongoMemoryServer`).

## 2. Observed Results (`task-890`)
- **Atomic Race (`os-proc-A` vs `os-proc-B`):** `raceWinners: 1` (**PASS** — exact one winner on initial acquisition).
- **Failover After Lease Expiry (`os-proc-C`):** `failoverAfterExpiryAcquired: true`, measured `failoverDelayMs: 3114 ms` (**PASS**).
- **Steal Test Caveat:** `stealWhileHeldAcquired: true` in harness strictly because spawning two fresh Windows Node processes exceeded the `1500 ms` test TTL before `os-proc-C` connected (in-process Jest test in `phase11MultiHospital.test.js` verified steal returns `false` while lease is valid).
- **Confirmed Offset-Tick Gap (`P11.1-SEC-03`):** `immediateReacquireAfterRelease: true` — `releaseLease()` sets `leaseUntil: now`, allowing a second instance with an offset timer to immediately re-run within the same interval window.
- **Renewal Gap:** No `renewLease()` heartbeat extension exists for cycles running longer than `ttlMs`.

## 3. Delivery Guarantee Classification
- Actual guarantee today: **At-least-once execution with idempotency** (via `Notification` unique `eventId` + recipient index and `MonitoringAlert` dedupe key) — **NOT strict exactly-once execution**.
