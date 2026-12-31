# MEDIFORM — PHASE 11.2B DISTRIBUTED SCHEDULER REPORT

**Date:** 30 December 2026  
**Local Verification:** `PASS` (`phase11_2a_scheduler_proc.json` + `phase11_2bStagingReadiness.test.js`)  
**Cloud Multi-Instance Verification (Gates G6, G7, G8):** **`BLOCKED`** (requires 2 provisioned cloud staging instances on Render + Atlas)

---

## 1. Phase 11.2B Mutation-Boundary Fencing Enhancement

In addition to Phase 11.2A's atomic `acquireLease()`, `renewLease()`, `releaseLease()`, monotonic `fencingToken`, DB-persisted `nextEligibleAt` cooldown, and `createLeaseRenewer()`, Phase 11.2B added:

- **`assertLeaseHeld(leaseName, { ownerId, fencingToken, now })`** in `backend/services/schedulerLeaseService.js`: performs a direct MongoDB existence check verifying `leaseName`, `ownerId`, `fencingToken`, and unexpired `leaseUntil > now`.
- Wired into the **actual mutation loops** of:
  - `processFollowUpRemindersAndStatuses()` (`followUpSchedulerService.js`) — checks ownership before processing each follow-up record.
  - `runMonitoringScan()` (`referralMonitoringService.js`) — checks ownership before creating/updating each alert (Step 3) AND before auto-resolving any alert (Step 4).

This prevents a stale owner whose lease expired or was stolen **between renewal timer ticks** from performing further database mutations in the loop.

*Verified locally in `backend/tests/phase11_2bStagingReadiness.test.js`:* both `FollowUp` (`status: 'SCHEDULED'`) and `MonitoringAlert` (`resolutionStatus: 'ACTIVE'`) remained completely untouched when ownership changed mid-cycle (`abortedForLeaseLoss: true`).

---

## 2. Required Cloud Tests (Pending Provisioned Staging Environment)

| Test | Description | Local Pre-Check | Cloud Staging Status |
|---|---|---|---|
| Test A — Simultaneous startup | Both Render instances start concurrently; only 1 acquires lease | `PASS` (2 OS procs) | `BLOCKED` (needs Render x2) |
| Test B — Lease renewal | Active instance renews atomically; stale owner rejected | `PASS` (2 OS procs) | `BLOCKED` |
| Test C — Instance failure | Terminate Instance A; Instance B recovers without manual DB edits | `PASS` (`2317 ms` failover) | `BLOCKED` |
| Test D — Stale owner protection | Expired owner blocked from performing protected mutations | `PASS` (`assertLeaseHeld`) | `BLOCKED` |
| Test E — Recovery | Restart Instance A; both coexist with 0 duplicate job outcomes | `PASS` (`0` duplicates) | `BLOCKED` |

> **Governance note:** Local two-process tests do **not** satisfy cloud Gates G6/G7/G8. Actual two-instance deployment on Render sharing a staging MongoDB Atlas cluster is required before marking those gates `PASS`.
