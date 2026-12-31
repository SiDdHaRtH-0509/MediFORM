# MediFORM — Reconciled Test Evidence Register (Phase 10.1)

**Reconciled:** 2026-12-30 (verified directly against Jest output, `audit_results.json`, `verify_offline_api.js`, and Expo web export)  
**Test Count Progression:**
- Pre-Audit Baseline: `13` suites / `325` tests passed / `0` skipped / `0` failed.
- Post-Hospital-Audit Security Patch: `14` suites / `330` tests passed (`+5` in `auditSecurityHardening.test.js`).
- Post-Phase 10 Hardening: `15` suites / `343` tests passed (`+13` in `phase10Hardening.test.js`).
- **Post-Phase 10.1 Gate:** **`16` suites / `348` tests passed / `0` skipped / `0` failed** (`+5` in `phase10_1AccountAndStorage.test.js`).

| Evidence ID | Test / Probe | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|
| EV-SUITE-01 | `backend` Jest regression (16 suites) | All pass | 16/16 suites, 348/348 tests passed | Regression test passed | `npm test` + targeted rerun after exporting `normalizeToSafeReasonCode` |
| EV-BUILD-01 | `frontend` `npm run build:web` | Exit `0` | Exit `0`, `1,966` modules, `2.73 MB` (`AppEntry-2b9f19244e2d889cefaa6fce70ef88a5.js`) | Regression test passed | Expo web export |
| EV-SEC-BUNDLE | Backend secret scan in `frontend/dist` | `0` matches | `0` matches | Regression test passed | `Select-String` across compiled JS bundle |
| EV-OFFLINE-01 | Production offline failure + recovery | Fail closed, purge legacy PHI, preserve `Idempotency-Key` | All 4 ops threw `NETWORK_UNAVAILABLE`; legacy keys purged; recovery restored `online: true` | Regression test passed | `verify_offline_api.js` |
| EV-STOR-01 | Sensitive draft storage cleanup | Zero PHI in `localStorage`/`sessionStorage`; cleared on logout & account switch | `TransferForm` in-memory only; `DoctorHomeView` read removed; `AuthContext` purges on logout/verifyOtp | Regression test passed | `phase10_1AccountAndStorage.test.js` |
| EV-ACCT-01 | `DELETE /api/user/profile` retention lifecycle | Block `HARD_DELETE` with dependencies; deactivate & revoke sessions; privacy-safe audits | `409 RETENTION_RECORDS_EXIST`; `200 DEACTIVATED_RECORDS_RETAINED`; `403 ACCOUNT_DEACTIVATED` on reuse/login; `4` audit entries with zero secrets | Regression test passed | `phase10_1AccountAndStorage.test.js` |
| SEC-01 | Patient substring IDOR (`pat10 → pat100`) | `403` | Pre-fix `200` → Post-fix `403` | Vulnerability corrected | `auditSecurityHardening.test.js`, `audit_results.json` |
| SEC-02 | Cross-hospital EMS status/vitals | `403` | Pre-fix `200` → Post-fix `403` | Vulnerability corrected | `auditSecurityHardening.test.js`, `audit_results.json` |
| SEC-03 | Unaffiliated doctor `/api/qr/dispatch` + phishing URL | `403` | Pre-fix `200` → Post-fix `403` | Vulnerability corrected | `auditSecurityHardening.test.js`, `audit_results.json` |
| SEC-04 | Unaffiliated doctor cancelling referral | `403` | Pre-fix `200` → Post-fix `403` | Vulnerability corrected | `auditSecurityHardening.test.js`, `audit_results.json` |
| SEC-05 | Unaffiliated doctor generating referral QR | `403` | Pre-fix `200` → Post-fix `403` | Vulnerability corrected | `auditSecurityHardening.test.js`, `audit_results.json` |
| SEC-06 | Unscoped `GET /api/screenings` & `/flagged` | `0` external records | Pre-fix `4` → Post-fix `0` | Vulnerability corrected | `auditSecurityHardening.test.js`, `audit_results.json` |
| SEC-07 | Unscoped `GET /api/referrals` | `0` external records | Pre-fix `3` → Post-fix `0` | Vulnerability corrected | `auditSecurityHardening.test.js`, `audit_results.json` |
| SEC-08 | Unaffiliated doctor reading follow-up by ID | `403` | Pre-fix `200` → Post-fix `403` | Vulnerability corrected | `auditSecurityHardening.test.js`, `audit_results.json` |
| SEC-09 | Revoked JWT on `/ems-status` | `403` | Pre-fix `200` → Post-fix `403` | Vulnerability corrected | `auditSecurityHardening.test.js`, `audit_results.json` |
| SEC-10 | EMS QR PIN brute-force counter | `failedAttempts >= 5` | Pre-fix `0` → Post-fix `5` | Vulnerability corrected | `auditSecurityHardening.test.js`, `audit_results.json` |
| SEC-11 | `forgot-password` `devOtp` & `challengeId` enum | Uniform body, no `devOtp` in prod | Uniform body verified in `NODE_ENV=production`; `devOtp` suppressed outside `test`/`SHOW_DEV_OTP=true` *(simulation script itself runs in `NODE_ENV=test`)* | Vulnerability corrected | `phase10Hardening.test.js`, `auditSecurityHardening.test.js` |
| SEC-12 | Unescaped RegExp in directory search | `200` | Pre-fix `500` → Post-fix `200` | Vulnerability corrected | `auditSecurityHardening.test.js`, `audit_results.json` |
| SEC-13 | `PUT /api/user/profile` hospital change re-verification | `RESUBMISSION_REQUIRED` | Pre-fix `VERIFIED` → Post-fix `RESUBMISSION_REQUIRED` | Vulnerability corrected | `auditSecurityHardening.test.js`, `audit_results.json` |
| SEC-14 | HTTP security headers (`nosniff`, `DENY`, `no-store`, `X-Request-Id`) | All present | All present | Regression test passed | `audit_results.json` |
| EV-EXT-SMTP | Live SMTP delivery | External inbox delivery | No credentials configured | Probe not tested | Isolated local env |
| EV-EXT-TWILIO | Live Twilio SMS delivery | External carrier delivery | No credentials configured | Probe not tested | Isolated local env |
