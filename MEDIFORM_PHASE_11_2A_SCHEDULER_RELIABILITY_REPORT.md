# MEDIFORM — PHASE 11.2A SCHEDULER RELIABILITY REPORT (`P11.1-SEC-03`)

**Date:** 30 December 2026  
**Finding ID:** `P11.1-SEC-03`  
**Initial Status:** `FAIL` (missing `renewLease()`, immediate re-acquisition after `releaseLease()`, no fencing token, no periodic renewal during long cycles)  
**Retest Status:** `PASS` (local unit + genuine 2-OS-process verification; cloud multi-instance staging validation remains `BLOCKED` / pending Phase 11.2B)

---

## 1. Root Cause Analysis

1. **Missing `renewLease()`:** Long-running cycles exceeding `ttlMs` could not atomically extend their lease, risking takeover while still executing.
2. **Immediate re-acquisition on release:** `releaseLease()` set `leaseUntil: now` without a DB-persisted cooldown boundary (`nextEligibleAt`), allowing an offset-tick second instance to immediately acquire and re-run inside the same scheduled interval.
3. **No fencing token:** Leases tracked only `ownerId`, with no monotonic token to distinguish newer acquisitions from stale owners.
4. **No renewal loop or graceful release in callers:** `followUpSchedulerService.js` and `referralMonitoringService.js` neither renewed held leases during long runs nor halted work on lease loss nor released active leases during shutdown.

## 2. Corrections Implemented

### 2.1 Lease Schema (`backend/models/SchedulerLease.js`)
- Added `fencingToken: { type: Number, default: 0 }` (monotonic counter incremented on every `acquireLease()`).
- Added `nextEligibleAt: { type: Date, default: null, index: true }` (DB-persisted cooldown timestamp set on clean release).

### 2.2 Lease Service (`backend/services/schedulerLeaseService.js`)
- **`acquireLease(leaseName, { ownerId, ttlMs, now })`:** Atomic conditional `findOneAndUpdate` requiring (`leaseUntil <= now` AND `nextEligibleAt` null/missing/`<= now`) OR (`ownerId` matches AND `leaseUntil > now`). Increments `runCount` and `fencingToken`, clears `nextEligibleAt: null`, handles `E11000` cleanly as `{ acquired: false, reason: 'LEASE_HELD_OR_IN_COOLDOWN' }`.
- **`renewLease(leaseName, { ownerId, fencingToken, ttlMs, now })`:** Atomic conditional update (`upsert: false`) requiring matching `leaseName`, `ownerId`, optional `fencingToken`, AND unexpired `leaseUntil > now`. Rejects expired, foreign, or stale-token renewals without creating duplicate documents.
- **`releaseLease(leaseName, { ownerId, fencingToken, status, cooldownMs, now })`:** Atomic conditional update (`upsert: false`) matching `leaseName`, `ownerId`, and optional `fencingToken`. Sets `leaseUntil: now` and `nextEligibleAt: cooldownMs > 0 ? now + cooldownMs : null`. Stale owners cannot release a newer owner's lease.
- **`createLeaseRenewer(leaseName, { ownerId, fencingToken, ttlMs, renewIntervalMs, onLeaseLost })`:** `.unref()` periodic timer renewing at `ttlMs / 3` (min `1000 ms`). On renewal failure or loss, sets `isLost() === true`, stops renewing, and invokes `onLeaseLost`.
- **`getLeaseStatus(leaseName)`:** Now also exposes `ownerId`, `fencingToken`, and `nextEligibleAt` (zero PHI).

### 2.3 Scheduler Callers (`followUpSchedulerService.js` & `referralMonitoringService.js`)
- Compute `leaseTtlMs` bounded for fast crash failover (`15–60 s` for follow-up; `30–60 s` for monitoring) and `cooldownMs = Math.floor(intervalMs * 0.85)` so offset-tick peer instances skip within the same interval while slight timer jitter does not starve the next tick.
- Start `createLeaseRenewer()` after lease acquisition and pass `shouldAbort: () => renewer.isLost()` into `processFollowUpRemindersAndStatuses()` and `runMonitoringScan()`.
- Track `leaseLostCount` in health metadata.
- Track active lease handle so `stopFollowUpScheduler()` / `stopMonitoringScheduler()` release held leases cleanly on shutdown (`status: 'IDLE'`, `cooldownMs: 0`).

## 3. Genuine 2-OS-Process Verification

**Evidence file:** `phase11_evidence/phase11_2a_scheduler_proc.json`  
**Script:** `scratch/phase11_2a_proc_test.js`  
**Environment:** Two distinct OS Node.js child processes (`pid: 39584` and `pid: 12844`) connected to an isolated `MongoMemoryServer` instance with synchronized startup barrier (`READY` signal) before testing.

| Check | Description | Result | Key Observation |
|---|---|---|---|
| `s01` | Instance A acquires lease | `PASS` | `fencingToken: 1` |
| `s02` | Instance B blocked while held | `PASS` | `LEASE_HELD_OR_IN_COOLDOWN` |
| `s03` | Instance A renews lease | `PASS` | `renewed: true`, `leaseUntil` extended |
| `s04` | Instance B still blocked after renewal | `PASS` | `LEASE_HELD_OR_IN_COOLDOWN` |
| `s05` | Instance A releases with `cooldownMs: 2000` | `PASS` | `nextEligibleAt` persisted in DB |
| `s06` | Cooldown blocks offset Instance B | `PASS` | `LEASE_HELD_OR_IN_COOLDOWN` |
| `s07` | Instance B acquires after cooldown elapses | `PASS` | `fencingToken: 2` |
| `s08` | Instance A cannot release B's lease | `PASS` | `LEASE_NOT_OWNED_OR_STALE_TOKEN` |
| `s09` | Instance A cannot renew B's lease | `PASS` | `LEASE_EXPIRED_OR_NOT_OWNED` |
| `s10` | Instance A killed (`SIGKILL`) holding 2000 ms TTL lease | `PASS` | `fencingToken: 3` |
| `s10b` | Instance B waits while crashed lease unexpired | `PASS` | Blocked until expiry |
| `s11` | Instance B recovers after expiry | `PASS` | `fencingToken: 4`, `failoverDelayMs: 2317` |
| `s12` | Stale fencing token renewal rejected | `PASS` | `LEASE_EXPIRED_OR_NOT_OWNED` |
| `s13` | Single lease document & zero duplicate job outcomes | `PASS` | `leaseDocumentCount: 1`, `duplicateJobCount: 0` across 4 cycles |

## 4. Consistency Guarantee Statement

- Local architecture provides **at-least-once scheduling with atomic lease exclusion, fencing tokens, cooldown hold, and idempotent business handlers** (not theoretical network-partition-proof exactly-once execution across arbitrary external side effects).
- Existing `phase11MultiHospital.test.js` distributed lease test and `phase10Hardening.test.js` heartbeat/overlap tests continue to pass unchanged.

## 5. Remaining Limitations

- All Phase 11.2A tests ran across two local OS processes against local `MongoMemoryServer`. Cloud multi-instance validation (two deployed staging containers against a cloud MongoDB cluster with real clock skew and network partitions) remains **NOT TESTED / BLOCKED pending Phase 11.2B**.
- In `gracefulShutdown`, `stopFollowUpScheduler()` and `stopMonitoringScheduler()` trigger asynchronous lease release right before `mongoose.connection.close()`. Under very fast SIGTERM teardown, the release may rely on `leaseUntil` expiry (still safe, zero permanent lock).
