# PHASE 11.3.1 — BACKEND DEPLOYMENT READINESS

**Date:** 30 December 2026  
**Local Code Status:** Ready for isolated staging deployment once provider access & approvals are granted.

---

## 1. Application Health & DB-Disconnected Readiness Check (Executed Locally)

Direct `supertest` check against `backend/app.js` with `mongoose.connection.readyState === 0` (disconnected):

| Endpoint | HTTP Status | Response Status / Flag | Secret / PHI Leak? |
|---|---|---|---|
| `GET /health` | `200` | `status: 'ALIVE'` | `false` |
| `GET /ready` | **`503`** | `ready: false`, `status: 'DEGRADED_DB'`, `database: 'disconnected'` | `false` |
| `GET /api/health` | **`503`** | `status: 'DEGRADED_DB'` | `false` |

*(Connected-DB `200` assertions are covered by `backend/tests/phase11_2bStagingReadiness.test.js`.)*

---

## 2. Configuration & Secret Naming Audit

| Variable | Consumer | Compatibility-Safe Plan |
|---|---|---|
| `NODE_ENV` | `app.js`, `envValidation.js`, `index.js`, `otpService.js`, `cryptoService.js` | `staging` or `production` (both fail-closed) |
| `PORT` | `backend/index.js` | `10000` on Render |
| `MONGODB_URI` | `backend/index.js` | Must be non-placeholder in `staging`/`production` (no silent memory fallback) |
| `JWT_SECRET` | `envValidation.js`, `authMiddleware.js` | Unique `>=32` chars; defaults rejected |
| `ENCRYPTION_KEY` / `AES_SECRET_KEY` | `envValidation.js`, `cryptoService.js` | Both accepted by code! **Plan:** standardize new deployments on `ENCRYPTION_KEY` while preserving `AES_SECRET_KEY` fallback for legacy envs |
| `OTP_SERVER_SECRET` | `envValidation.js`, `otpService.js` | Unique `>=32` chars; defaults rejected in `staging`/`production` |
| `CORS_ORIGIN` | `app.js`, `envValidation.js` | Exact origin allowlist; wildcards rejected |
| `SMTP_*` | `otpService.js` | Dedicated staging sandbox; sanitized error logging |
| `TWILIO_*` | `smsProviderService.js` | Not implemented; reports `SMS_NOT_CONFIGURED` / `SMS_PROVIDER_UNAVAILABLE` |

---

## 3. Database Readiness

- Connection pool: `minPoolSize: 5`, `maxPoolSize: 25`, `serverSelectionTimeoutMS: 5000`, `socketTimeoutMS: 45000`.
- Tenant isolation: Enforced in controllers/middleware; verified across 3 synthetic hospitals locally.
- Index enhancement recommended before pilot: add `Transfer.fh` / `Transfer.th` and `Referral.referringHospital` indexes.
- `SchedulerLease`: unique index on `leaseName`, indexes on `leaseUntil` and `nextEligibleAt`.

---

## 4. Multi-Instance Compatibility Audit

| Component | Behavior on `numInstances: 2` | Risk / Recommendation |
|---|---|---|
| `SchedulerLease` + `fencingToken` + `assertLeaseHeld()` | MongoDB-backed atomic exclusion, renewal, cooldown, mutation fencing | **Retain** — no Redis needed |
| `Notification` creation | Unique/idempotent `eventId` + `11000` race handling | Safe across instances |
| `schedulerState` / `monitoringState` | Per-process memory | Health on standby instance shows local `lastSuccessAt` (not cluster-wide) — acceptable for staging; document when interpreting `/ready` |
| `backend/middleware/rateLimiter.js` (`authLimiter`: 15/15m, `transferLimiter`: 300/15m, `qrGenLimiter`: 120/15m, `qrValLimiter`: 20/15m) | Default `express-rate-limit` in-process `MemoryStore` | Effective per-IP cap is `2×` across 2 instances (e.g. `30` auth, `40` QR validations / 15 min) — acceptable for staging; consider shared store pre-production if strict global rate limits required |
