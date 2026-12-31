# MediFORM — Phase 11 Multi-Hospital Operational Audit

**Date:** 2026-12-30  
**Environment:** Isolated 3-hospital synthetic staging (`mongodb-memory-server` + Express + built `frontend/dist` + atomic MongoDB `SchedulerLease`). Zero production mutations, zero real patient data.

## 1. Multi-Hospital Environment Established
- **Hospital A — Central General Hospital:** Emergency, General Medicine, Cardiology, Neurology (`Dr. Central ED`, `Dr. Central Med`, `pat-cgh-01`).
- **Hospital B — City Specialty Hospital:** Cardiology, Neurology, Orthopaedics, Intensive Care (`Dr. City Cardio`, `Dr. City Cardio 2`, `Dr. City ICU`, `pat-csh-02`).
- **Hospital C — Regional Medical Centre:** Emergency, General Medicine, Radiology, Laboratory (`Dr. Regional Rad`, `Dr. Board Verifier`).
- **Role Reality Check:** Schema supports `['doctor', 'patient']` plus `isInstitutionalVerifier`. Self-registration for `nurse` and `hospital_admin` returns `400 INVALID_ROLE`; their dedicated workflows remain **`BLOCKED`** pending institutional RBAC policy approval.

## 2. Cross-Hospital Scenarios Executed
| Scenario | Description | Result | Evidence |
|---|---|---|---|
| **Scenario A** | Routine Hospital A → Hospital B referral, consent granted, full lifecycle ack → close; Hospital C & non-consented Hospital B ICU doctor blocked | **PASS** | `phase11MultiHospital.test.js` |
| **Scenario B** | Emergency priority referral (NEWS2 HIGH on O₂) Hospital A → Hospital B | **PASS** | `phase11MultiHospital.test.js` |
| **Scenario C** | Reassignment `Cardio 1 → Cardio 2`; old doctor blocked (`403`), new doctor allowed (`200`), assignment history audited | **PASS** | `phase11MultiHospital.test.js` |
| **Scenario D** | Unavailable backend / idempotent retry prevents duplicate transfer; 48h archive exposes exactly 4 fields | **PASS** | `phase11MultiHospital.test.js`, `verify_offline_api.js` |

## 3. Distributed Scheduler & Recovery Validation
- Replaced process-only execution with **MongoDB-backed atomic lease locking** (`backend/models/SchedulerLease.js` + `backend/services/schedulerLeaseService.js`).
- **2-Instance Concurrent Competition:** Verified `Promise.all([acquireLease(instance-A), acquireLease(instance-B)])` yields **exact 1 winner**; loser cannot steal while valid; loser **automatically takes over** after lease expiry (`runCount: 2`, `lastRunStatus: 'SUCCESS'`).
- **Health Endpoint:** `GET /api/health` exposes `mode: 'mongo_atomic_lease'`, `distributedLockConfigured: true`, heartbeat status, zero PHI, and `503 DEGRADED_DB` when DB disconnects.

## 4. Real-Time & External Integrations
| Capability | Implementation | Status |
|---|---|---|
| In-app notifications | MongoDB `Notification` + deterministic `eventId` dedupe | **PASS** |
| Real-time UI updates | HTTP polling (`setInterval`) — **NO WebSocket/SSE/Push** | Documented limitation |
| SMTP email / OTP | `nodemailer` configured optionally; no live credentials in workspace | **NOT TESTED (live)** |
| Twilio SMS | Env-gated; falls back to `NATIVE_SMS_BRIDGE_AND_IN_APP` | **NOT TESTED (live)** |
| Government medical registry | No external API integration; manual institutional verifier review only | **NOT IMPLEMENTED** |

## 5. Hospital Operational Dashboard Assessment
- Clinicians see incoming/outgoing referrals, pending/unassigned filters, follow-up queues, deterministic monitoring alerts, and rolling 48h vs minimal archive cleanly without exposing unconsented PHI or cluttering the Homepage.
- **Limitation:** No cross-department `hospital_admin` SLA executive dashboard exists yet (role not implemented).
