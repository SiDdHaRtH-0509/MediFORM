# MEDIFORM — PHASE 11.2B MULTI-HOSPITAL STAGING REPORT

**Date:** 30 December 2026  
**Local Multi-Hospital Suite:** `PASS` (`backend/tests/phase11MultiHospital.test.js` + `seedStagingHospitals.js`)  
**Cloud Staging Validation (Gate G11 / G12):** **`BLOCKED`** (requires deployed staging frontend, backend, and Atlas cluster)

---

## 1. Synthetic Staging Hospital Seed Script

Created `backend/scripts/seedStagingHospitals.js` (idempotent, zero hardcoded passwords, synthetic `.invalid` emails):
- **Safety Guards (`assertSafeStagingEnv`):**
  - **Refuses** to run when `NODE_ENV === 'production'`.
  - **Refuses** non-staging `MONGODB_URI` containing `prod`/`production` without `staging`.
  - Requires `STAGING_SEED_PASSWORD` (`>= 12` chars) supplied at runtime.
- **Synthetic Hospitals Seeded:**
  1. `Central General Hospital` (`ed.doc@cgh-staging.invalid`, `PAT-STG-CGH-001`)
  2. `City Specialty Hospital` (`cardio.doc@csh-staging.invalid`, `PAT-STG-CSH-001`)
  3. `Regional Medical Centre` (`med.doc@rmc-staging.invalid`)
- **Synthetic Records:** 1 `Screening` (`SCR-STG-001`), 1 `Referral` (`REF-STG-001`), 1 `Transfer` (`PAT-STG-CGH-001`) — all clearly marked `SYNTHETIC STAGING FIXTURE — NOT A REAL PATIENT`.
- **Schema Verification:** Tested against real Mongoose schemas (idempotent across repeated runs; `5` users ensured) in `backend/tests/phase11_2bStagingReadiness.test.js`.

## 2. Cloud Validation Checklist (Pending Staging Deployment)

Once staging is deployed, execute against the **staging URL** only:
- Hospital A ↔ B ↔ C direct API isolation & cross-hospital referral authorization.
- Consent grant, purpose/category scope, QR + PIN verification, and consent revocation invalidating active sessions.
- Referral reassignment revoking previous recipient access.
- Audit log verification (zero raw phone/PIN/OTP/PHI leakage).
- Repeat `phase11_evidence` probes against live staging URLs (never production).
