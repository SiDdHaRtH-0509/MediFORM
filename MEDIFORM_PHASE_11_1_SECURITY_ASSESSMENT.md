# MediFORM — Phase 11.1 Security Assessment

**Date:** 2026-12-30 | **Scope:** Independent audit of auth, OTP, RBAC, isolation, secrets, API, and frontend storage.

## New Independent Findings Discovered in Phase 11.1
| ID | Severity | Component | Finding & Evidence | Status |
|---|---|---|---|---|
| **P11.1-SEC-01** | **P1 (High)** | `backend/services/otpService.js:100–106` | When `NODE_ENV='production'` and SMTP fails, `if (env !== 'test')` still prints the live 6-digit OTP code to stdout logs (reproduced in `task-890`: `[DEV OTP SERVICE] OTP Code: ...` printed under `NODE_ENV=production`). Fix: restrict dev OTP console logging strictly to `env === 'development'`. | **OPEN (P1)** |
| **P11.1-SEC-02** | **P1 (High)** | `backend/controllers/transferController.js:1249` | Setting `TWILIO_ACCOUNT_SID` returns `gatewayMode: 'CARRIER_GATEWAY'` even though no `twilio` package or carrier SMS send exists. Risk of clinicians assuming an emergency SMS was delivered by carrier when it was not. | **OPEN (P1)** |
| **P11.1-SEC-03** | **P2 (Medium)** | `backend/services/schedulerLeaseService.js` | No `renewLease()` for runs exceeding `ttlMs`; `releaseLease()` sets `leaseUntil: now`, allowing offset instances to re-execute inside the same interval window. | **OPEN (P2)** |
| **P11.1-SEC-04** | **P2 (Medium)** | `backend/controllers/authController.js:378` | Password min length `6` without complexity check or per-account brute-force lockout beyond IP limiter. | **OPEN (P2)** |
| **P11.1-SEC-05** | **P2 (Medium)** | `backend/controllers/doctorProfileController.js:307,980` | Profile photo URL/MIME unvalidated; `Content-Disposition` filename unsanitized. | **OPEN (P2)** |

## Previously Fixed & Independently Re-Verified Controls
- **No P0 unresolved vulnerabilities** found in local code/tests: `SEC-01..SEC-14`, 3-hospital isolation, consent revocation (`410` QR / `403` direct read), reassigned doctor lockout (`403`), revoked JWT & deactivated account enforcement (`403`), uniform `forgot-password` in `NODE_ENV=production`, fail-closed startup (`exitCode: 1`, `secretLeakedInLogs: false`), zero secrets in `frontend/dist`, zero browser PHI draft persistence.
- **Unverified in cloud:** Live staging TLS, WAF, Render/Vercel CORS & env dashboards, external penetration test (**`NOT TESTED`**).
