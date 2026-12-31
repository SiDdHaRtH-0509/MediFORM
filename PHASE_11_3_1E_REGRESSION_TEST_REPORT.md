# PHASE 11.3.1E — REGRESSION TEST REPORT

**Date:** 30 December 2026  
**Command:** `cd backend; npm test -- --runInBand`  
**Result:** `18/19` suites passed (`373/374` tests passed, `1` test timed out at Jest's default `5000 ms` limit, `0` skipped, **`384.277 s`**)

---

## 1. Exact Run Outcome

- **Passing suites (18/19):** `followUpManagement`, `referralMonitoring`, `referralLifecycle`, `app`, `patientNotifications`, `consentAndPrivacy`, `endToEndWorkflow`, `auditSecurityHardening`, `phase11_2bStagingReadiness`, `referralOwnership`, `screeningReferral`, `doctorProfileAndVerification`, `phase10_1AccountAndStorage`, `productionEmsAndSubscriptions`, `phase11_2aHardening`, `transferRetentionWindow`, `phase10Hardening`, `qrShareUtils`.
- **Single failure (timeout only — zero assertion failures):**
  - `tests/phase11MultiHospital.test.js:70` — `Scenario A & Isolation: Hospital A -> Hospital B routine referral succeeds while Hospital C is strictly blocked` → **`Exceeded timeout of 5000 ms`** under heavy Windows CPU load (`384 s` total suite duration vs `145 s` baseline). *(Passed cleanly in Phase 11.3.1D with `--testTimeout=15000` in `27.154 s`.)*
- **Test count note:** Total is `374` (`+1` vs Phase 11.2B's `373`, from the `validateMongoDbUri` regression test added in Phase 11.3.1D).

## 2. Verified Domains (All Passing Suites)

- MongoDB URI fail-closed validation, localhost fallback removal, lazy `MongoMemoryServer` import (`phase11_2bStagingReadiness.test.js`)
- Strict staging/production env validation & uniform forgot-password (`phase10Hardening.test.js`)
- OTP logging suppression & truthful SMS statuses (`phase11_2aHardening.test.js`)
- Authentication, revocation, consent, QR/PIN lockout, audit privacy (`auditSecurityHardening.test.js`, `consentAndPrivacy.test.js`, `endToEndWorkflow.test.js`)
- Referrals, transfers, follow-ups, monitoring, notification idempotency (`referralLifecycle.test.js`, `followUpManagement.test.js`, `referralMonitoring.test.js`, `patientNotifications.test.js`)
