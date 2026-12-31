# MediFORM — Phase 11 Security Assessment

**Date:** 2026-12-30  
**Scope:** Multi-hospital isolation, consent enforcement, auth/session revocation, draft storage hygiene, account lifecycle, and production configuration hardening.

## 1. Multi-Hospital & Authorization Controls Tested
| Control | Result | Evidence |
|---|---|---|
| Hospital C unaffiliated doctor blocked from Hospital A→B referrals, listings, screenings, QR gen, cancel | **PASS** (`403` / `0` records) | `phase11MultiHospital.test.js` |
| Same-hospital non-consented doctor (`Hospital B ICU`) blocked from doctor-specific referral | **PASS** (`403`) | `phase11MultiHospital.test.js` |
| Removed receiving doctor post-reassignment blocked from acknowledging | **PASS** (`403`) | `phase11MultiHospital.test.js`, `auditSecurityHardening.test.js` |
| Cross-patient IDOR (`pat10 → pat100`, `patA → patB`) | **PASS** (`403`) | `auditSecurityHardening.test.js`, `phase11MultiHospital.test.js` |
| Consent revocation invalidates QR (`410`) AND direct transfer read (`403`) | **PASS** | `phase11MultiHospital.test.js` |
| Revoked JWT (`tokenVersion`) & deactivated accounts blocked on all routes including EMS | **PASS** (`403`) | `auditSecurityHardening.test.js`, `phase10_1AccountAndStorage.test.js` |
| `PUT /api/user/profile` hospital change triggers `RESUBMISSION_REQUIRED` | **PASS** | `auditSecurityHardening.test.js` |
| EMS QR PIN brute-force counter increments `failedAttempts` + checks consent revocation | **PASS** | `auditSecurityHardening.test.js` |
| `dispatchQR` enforces issuer/recipient auth, validates `shareUrl` origin, omits raw PIN from link email/notification | **PASS** | `auditSecurityHardening.test.js`, `qrController.js` |
| Uniform `forgot-password` body & zero `devOtp` outside `NODE_ENV=test` | **PASS** | `phase10Hardening.test.js` |
| Zero backend secrets in `frontend/dist` bundle | **PASS** (`0` matches) | `Select-String` scan |
| Zero PHI draft persistence in `localStorage`/`sessionStorage`; purged on logout & account switch | **PASS** | `phase10_1AccountAndStorage.test.js` |
| Fail-closed prod config (`JWT_SECRET`, `ENCRYPTION_KEY`, `OTP_SERVER_SECRET`, `CORS_ORIGIN`) | **PASS** | `phase10Hardening.test.js` |
| Unsupported roles (`nurse`, `hospital_admin`) rejected at registration | **PASS** (`400 INVALID_ROLE`) | `phase11MultiHospital.test.js` |

## 2. Open Residual Security Risks
1. **Password policy (P2):** Minimum 6 chars without complexity check; no per-account lockout beyond IP rate limiter (`authLimiter`).
2. **External penetration test (Governance):** Live TLS/WAF/Render/Vercel dashboard settings not yet audited.
3. **Profile photo URL validation (P2)** & **`Content-Disposition` filename sanitization (P2)** in `doctorProfileController.js`.
4. **No live SMTP/Twilio verification:** End-to-end MFA delivery over real carrier networks remains untested.
