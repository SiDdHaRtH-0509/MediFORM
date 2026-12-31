# MediFORM — Full Hospital Operational & Software Validation Audit

**Audit Date:** 2026-12-30  
**Target Codebase:** `c:\Users\clsid\MediForm` (commit base `63725af` + targeted security hardening patch applied locally, **not pushed to production**)  
**Audit Role:** Multidisciplinary Hospital Operations, Clinical Safety & Software Validation Team  
**Test Environment:** Isolated ephemeral staging (`mongodb-memory-server` + local Express on `127.0.0.1:0`/`127.0.0.1:5000` + built `frontend/dist` served statically, headless Chromium CDP). Zero production mutations, zero real patient data, zero external SMTP/SMS dispatch.  
**Data Handling Notice:** Synthetic accounts and synthetic scenarios only. No passwords, JWT tokens, secret keys, OTP codes, or real clinical records appear in this report.

---

## A. Executive Summary

### What Was Tested
MediFORM was audited end-to-end as a connected hospital coordination system spanning:
`Patient Intake → Clinical Screening (NEWS2/CDS) → Risk Flagging → Referral Creation → Doctor Assignment → Consent-Based QR/PIN Handoff → Receiving Acknowledgement → Treatment Documentation → Follow-Up Management → Deterministic Risk Monitoring → Care Confirmation → Referral Closure`.

Evaluation combined:
1. Full static review of backend routes, controllers, middleware, models, services, schedulers, and frontend API/storage/UI code.
2. Baseline automated Jest regression suite (`13` suites, `325` tests) followed by post-fix full regression suite (`14` suites, `330` tests including new `auditSecurityHardening.test.js`).
3. Live isolated multi-department hospital simulation script executing Workflows 1–8, Scenarios C/E/F/G, 14 targeted security/authorization probes, DB index inspection, and HTTP concurrency benchmarks (`1, 5, 10, 25, 50` concurrent clients).
4. Real-browser headless Chromium UX, accessibility, `localStorage`, and responsive audit across `1920×1080`, `1366×768`, `768×1024`, and `390×844`.

### Overall Findings
- **Major Strengths:**
  - Strong core referral lifecycle state machine with explicit acknowledgement, treatment documentation requirement, care confirmation, unresolved follow-up closure safeguard (including `MISSED`), and immutable terminal states (`COMPLETED`, `CANCELLED`).
  - Solid server-side rolling 48-hour transfer access minimization (`GET /api/transfers/history/recent` vs 4-field-only `GET /api/transfers/history/archive` — zero clinical field leakage confirmed via API and search probe).
  - Real AES-256-GCM encrypted QR payload storage, bcrypt-hashed 6-digit PINs, 5-attempt lockout on `/api/qr/validate/:uuid`, non-PHI `/api/qr/info/:uuid`, and QR scan non-acknowledgement invariant.
  - Strong credential verification workflow with anti-self-verification enforcement (`SELF_VERIFICATION_PROHIBITED`), document ownership restriction, and material credential change re-verification.
  - Clean, distraction-free redesigned Homepage (4 primary destinations), auto-hover expandable sidebar, zero horizontal overflow on all 4 tested viewports, zero console errors, and `localStorage` containing only `mediform_token` and `mediform_ui_preferences_v1` during online backend operation.
  - Comprehensive audit trail (`38` distinct action types, `280` logged events in a single simulation run) and strong MongoDB indexing across all 10 core collections.
- **Critical Weaknesses Discovered (Pre-Fix → Status):**
  - **13 of 14 live security probes initially FAILED** (including **P0** patient substring IDOR `pat10 → pat100`, **P0** `devOtp` leakage when SMTP is unconfigured, **P1** cross-hospital access across EMS, `dispatchQR`, referral cancel/QR, unscoped screenings/referrals listings, follow-up reads, revoked JWT accepted on EMS routes, unthrottled EMS QR PIN guesses, `PUT /api/user/profile` verification bypass, and removed-doctor acknowledgement post-reassignment).
  - **12 of those 13 defects were fixed minimally and verified PASS** in both the live simulation (`13/14 → 1/14 FAIL`, where the remaining `SEC-11` flag reflects `NODE_ENV=test` returning `devOtp` plus remaining `forgot-password` `challengeId` account enumeration) and the new Jest regression suite (`330/330` tests passing).
  - **Unresolved architectural, clinical-governance & operational blockers remain** (detailed in Sections E, F, and K): silent frontend offline mock fallback masking backend outages (`api.js:1038–1041`), hardcoded secret fallbacks (`JWT_SECRET`, `ENCRYPTION_KEY`, `OTP_SERVER_SECRET`) with warn-only production checks, clinical NEWS2 discrepancies (Fahrenheit vs Celsius scoring mismatch, missing Air/O2 `+2` parameter, missing SpO2 Scale 2, empty vitals scoring `0`), missing `nurse`/`hospital_admin`/`system_operator` roles, no real-time WebSocket/SSE push, no external scheduler heartbeat, and no live government medical-registry verification integration.

### Overall Readiness Assessment
**Verdict: `DEVELOPMENT READY`** (see Section M for evidence and exit criteria to reach `PILOT CANDIDATE`).

---

## B. Application Inventory

| Layer | Technology & Key Modules | Notes / Evidence |
|---|---|---|
| **Frontend** | React Native Web / Expo SDK 52 (`frontend/src/`), built via `npm run build:web` | `1,966` modules; JS bundle `AppEntry-5d474a3d24a2c5d9a34d00714e2078a6.js` (`2.76 MB`). Deployed via Vercel (`vercel.json`). |
| **Backend API** | Node.js `v24.11.1`, Express (`backend/app.js`, `backend/index.js`) | 13 mounted route groups under `/api/*`, plus `GET /api/health`. Trust proxy enabled (`1`). `10mb` JSON body limit. |
| **Database** | MongoDB via Mongoose (`backend/models/`) | 10 core collections inspected (`Transfer`, `Referral`, `FollowUp`, `MonitoringAlert`, `Screening`, `Consent`, `QRSession`, `Notification`, `AuditLog`, `User`). |
| **Authentication** | 2-phase email OTP + JWT (`authController.js`, `authMiddleware.js`, `otpService.js`) | 24h JWT with DB `tokenVersion` revocation check. Rate-limited via `express-rate-limit`. |
| **Clinical Decision Support** | Deterministic rules (`backend/services/cdsService.js`) | 6-parameter NEWS2-derived scoring + string/group drug-allergy cross-reaction check. **Not ML/AI; requires qualified clinical validation.** |
| **Notifications** | In-app `Notification` model (`notificationService.js`) + optional `nodemailer` SMTP | Deterministic `eventId` deduplication per recipient. **No SMS carrier gateway active unless Twilio env vars configured.** |
| **Schedulers / Monitoring** | `setInterval` loops (`followUpSchedulerService.js`, `referralMonitoringService.js`) | Follow-up: 60s default (no overlap mutex). Monitoring: 15m default (has `isScanRunning` mutex). **Deterministic rules only — not ML prediction.** |
| **Real-Time Transport** | HTTP polling (`setInterval`) only | **NO WebSockets / SSE / native push notifications** exist in the codebase. |
| **External Integrations** | Optional SMTP (`nodemailer`), optional Twilio SMS env check, Vercel frontend proxy, Render backend (`mediform-backend.onrender.com`) | Unconfigured in isolated test environment. **No official government medical-registry verification API exists.** |
| **Security Headers** | `app.js:41–56` | `X-Request-Id`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Strict-Transport-Security` (prod), `Cache-Control: no-store` on `/api/`. |
| **CORS** | `app.js:31–39` | Comma-separated `CORS_ORIGIN` in production, falling back to `'*'` if unset. |

---

## C. Hospital Simulation

### Departments Modeled
9 synthetic departments: **Emergency Department**, **General Medicine**, **Cardiology**, **Neurology**, **Orthopaedics**, **Intensive Care Unit**, **Radiology**, **Laboratory**, **Hospital Administration**.

### Synthetic Users & Role Reality Check
| Role Category | Schema Support (`User.role`) | Simulation Accounts Created | Finding |
|---|---|---|---|
| **Referring Doctor** | `doctor` | `Dr. Synthetic ED-1` (Metro General Hospital) | Supported |
| **Receiving Specialists** | `doctor` | GenMed, Cardio-1, Cardio-2, Neuro (Apex Specialty Center); Ortho unverified (Metro); ICU-Ext (City External Hospital) | Supported |
| **Institutional Verifier** | `doctor` + `isInstitutionalVerifier: true` | `Dr. Synthetic Verifier` (Hospital Administration) | Supported (self-verification blocked) |
| **Patient** | `patient` (direct DB creation only) | `pat10`, `pat100` (synthetic internal accounts) | Public `/api/auth/register` rejects `role: 'patient'` (`400 INVALID_ROLE`) |
| **Nurse / Clinical Support** | **NOT IMPLEMENTED** | Registration attempt tested | Pre-fix: silently coerced `role: 'nurse'` → `doctor` (`200`). **Post-fix:** rejected (`400 INVALID_ROLE`). |
| **Hospital Administrator** | **NOT IMPLEMENTED** | Not fabricated | No dedicated institutional oversight role or RBAC policy exists. |
| **System Operator** | **NOT IMPLEMENTED** | Evaluated via `GET /api/health` | Zero PHI on `/api/health`; no dedicated operator console or scheduler health telemetry. |

### Scenarios Executed
- **Scenario A (Routine Transfer & Lifecycle):** Screened (`HbA1c` abnormal), referred to General Medicine, acknowledged → accepted → treatment started → documented → follow-up scheduled → confirmed → closed. **PASS**.
- **Scenario B (Emergency Cardiology Transfer):** Screened (NEWS2 16 + Troponin abnormal + Penicillin/Amoxicillin conflict), referred to Cardiology with `Emergency` priority. **PASS**.
- **Scenario C (Receiving Doctor Unavailable / Reassignment):** Reassigned from `Cardio-1` to `Cardio-2`. Pre-fix: `Cardio-1` could still acknowledge (`200`). **Post-fix:** `Cardio-1` blocked (`403`).
- **Scenario D (Missed Follow-Up):** Past-due (-50h) appointment transitioned to `MISSED`, dispatched 1 alert per recipient (2 total: patient + responsible doctor), second scheduler cycle dispatched `0` duplicates, referral closure blocked (`400`) until follow-up completed. **PASS**.
- **Scenario E (Consent Revoked Mid-QR):** Active QR session invalidated upon consent revocation; subsequent `/api/qr/validate/:uuid` returned `410 QR_EXPIRED`. EMS QR auth now also checks consent revocation (post-fix). **PASS**.
- **Scenario F (Concurrent Simultaneous Transfers):** 10 parallel transfers created across distinct synthetic patients → `10/10` HTTP `201`, `10` unique IDs, zero cross-patient corruption. **PASS**.
- **Scenario G (Doctor Affiliation Change):** Pre-fix: `PUT /api/user/profile` updated `hospitalName` while keeping `VERIFIED`. **Post-fix:** transitions to `RESUBMISSION_REQUIRED` and logs `CREDENTIALS_REVERIFICATION_TRIGGERED`. **PASS**.
- **Scenario H (System Interruption / DB Unavailability):** Static inspection confirmed `frontend/src/services/api.js:1038–1041` silently falls back to `handleOfflineMockFallback`, returning fake `success: true` and storing unencrypted PHI in `localStorage` (`mediform_transfers`). **FAIL — Architectural Risk (not silently removed without product-owner approval of offline UX).**

---

## D. Functional Test Results

| Workflow / Feature | Test Case | Expected | Actual | Status | Evidence |
|---|---|---|---|---|---|
| **WF-1 Patient Intake** | Neonatal transfer (`age: 0`) | `201 Created` | Pre-fix: `400 MISSING_FIELDS`; **Post-fix: `201`** | **PASS (fixed)** | `audit_results.json`, `auditSecurityHardening.test.js` |
| **WF-1 Patient Intake** | Invalid blood group (`Z+`) | `400` | `400` | **PASS** | `audit_results.json` |
| **WF-1 Patient Intake** | Contradictory allergy (`NKDA` + drug) | `400` | `400` | **PASS** | `audit_results.json` |
| **WF-1 Patient Intake** | Duplicate submission with `Idempotency-Key` | Replay same `_id` | `201`, same `_id` | **PASS** | `audit_results.json` |
| **WF-2 Screening** | Normal vs emergency flagging | `false` / `true` | Normal `false`; Emergency `true` (NEWS2 `16`, `Emergency`) | **PASS** | `audit_results.json` |
| **WF-2 Screening** | Temperature entered in °F (`98.6`) | Score `0` (or °F rejected) | Scored **`+2`** as ≥39.1°C | **FAIL (clinical review)** | `audit_results.json` `news2Audit` |
| **WF-2 Screening** | Supplemental O2 parameter | `+2` per RCP NEWS2 | Ignored (`0`) | **NOT IMPLEMENTED** | `cdsService.js:24–140` |
| **WF-2 Screening** | Short allergy substring (`ace` vs `Paracetamol`) | No false alert | Fired `CRITICAL Direct Allergy Match` | **FAIL (clinical review)** | `audit_results.json` |
| **WF-3 Referral** | Normal screening referral blocked | `400` | `400` | **PASS** | `audit_results.json` |
| **WF-3 Referral** | Missing consent blocked | `403` | `403` | **PASS** | `audit_results.json` |
| **WF-3 Referral** | Unverified doc when `requireVerifiedDoctor: true` | `400` | `400` | **PASS** | `audit_results.json` |
| **WF-3 Referral** | Duplicate active referral blocked | `409` | `409` | **PASS** | `audit_results.json` |
| **WF-4 Secure Handoff** | `/api/qr/info/:uuid` zero PHI | No PHI | `infoExposesPhi: false` | **PASS** | `audit_results.json` |
| **WF-4 Secure Handoff** | Wrong PIN lockout (6 attempts) | `401×5`, then `429` | `[401,401,401,401,401,429]` | **PASS** | `audit_results.json` |
| **WF-4 Secure Handoff** | Patient-safe QR view excludes internal IDs | True | `true` | **PASS** | `audit_results.json` |
| **WF-4 Secure Handoff** | QR scan does not auto-acknowledge | `PENDING` | `true` (`PENDING`) | **PASS** | `audit_results.json` |
| **WF-5 Lifecycle** | Early close / unauth ack / reopen terminal | `400` / `403` / `400` | `400` / `403` / `400` | **PASS** | `audit_results.json` |
| **WF-5 Lifecycle** | Full happy path ack → close | `200` all steps | `200` all steps | **PASS** | `audit_results.json` |
| **WF-6 Follow-Ups** | Patient check-in ≠ clinical completion | Status ≠ `COMPLETED` | `checkInDidNotComplete: true` | **PASS** | `audit_results.json` |
| **WF-6 Follow-Ups** | Referral closure blocked while unresolved | `400` | `400` | **PASS** | `audit_results.json` |
| **WF-6 Follow-Ups** | Scheduler transitions `MISSED`, idempotent 2nd run | `0` dups on 2nd run | `missedStatusTransitioned: true`, `2ndRun: 0` | **PASS** | `audit_results.json` |
| **WF-7 Monitoring** | Deterministic alert detection & persistence | Tested | `referralMonitoring.test.js` **PASS** (note: ad-hoc `updateOne({ createdAt })` in simulation script bypassed Mongoose `timestamps` override — reported transparently rather than fabricated) | **PASS (Jest suite)** | `referralMonitoring.test.js` |
| **WF-8 Verification** | Anti-self-verification | `403 SELF_VERIFICATION_PROHIBITED` | `403 SELF_VERIFICATION_PROHIBITED` | **PASS** | `audit_results.json` |
| **WF-8 Verification** | Non-verifier / unauthorized doc access | `403` / `403` | `403` / `403` | **PASS** | `audit_results.json` |
| **48h Data Minimization** | Recent vs Archive (>48h) API projection | 4 fields only | `['patientName','fromHospital','toHospital','transferredAt']`, zero PHI leak, diagnosis search returns `0` | **PASS** | `audit_results.json` |
| **Regression Suite** | Full backend Jest run | All pass | **14/14 suites, 330/330 tests passed** | **PASS** | `npm test` + `auditSecurityHardening.test.js` |
| **Frontend Build** | `npm run build:web` | Exit 0 | Exit 0 (`1,966` modules, `2.76 MB` JS) | **PASS** | Expo web export |

---

## E. Clinical Workflow Assessment

Software execution works cleanly across the core intake-to-closure chain. **Important distinction:** software test success does **not** constitute clinical certification or validated clinical effectiveness.

Items requiring **qualified clinical review** before hospital pilot (intentionally **not** silently altered in code):
1. **Temperature Unit Mismatch (`payloadValidator.js:97` vs `cdsService.js:110–122`):** Validator accepts Fahrenheit (`77–113°F`), but `calculateNEWS2` scores all numbers as Celsius. Entering `98.6°F` falsely adds `+2` (fever).
2. **Incomplete RCP NEWS2 Specification (`cdsService.js:24–140`):** Omits **Air vs Supplemental Oxygen (`+2`)** and **SpO2 Scale 2** (hypercapnic respiratory failure).
3. **Missing Vitals Score `0 / LOW RISK`:** Passing `{}` produces `score: 0, riskLevel: 'LOW'` rather than an `INCOMPLETE_OBSERVATIONS` warning.
4. **Drug-Allergy Substring Matching (`cdsService.js:166`):** `medName.includes(algName) || algName.includes(medName)` creates false-positive critical alerts (verified: `"ace"` triggers on `"Paracetamol"`).
5. **Single-Parameter `score === 3` Labeling:** Implemented as `MEDIUM RISK` (urgent review); RCP NEWS2 designates it **Low-Medium clinical risk** requiring urgent clinician-led assessment.

---

## F. Security and Privacy Assessment

| ID | Finding | Sev | Pre-Fix | Post-Fix | Status |
|---|---|---|---|---|---|
| **SEC-01** | Patient substring IDOR (`targetPid.includes(userPid)`) allowed `pat10` to read `pat100` | **P0** | `200` | **`403`** | **FIXED** |
| **SEC-02** | `authorizeDoctorOrQRSession` granted any doctor EMS access across hospitals | **P1** | `200` | **`403`** | **FIXED** |
| **SEC-03** | `dispatchQR` lacked caller authorization, allowed arbitrary `shareUrl` & unescaped regex | **P1** | `200` | **`403`** | **FIXED** |
| **SEC-04** | `cancelReferral` allowed external unaffiliated doctor to cancel any referral | **P1** | `200` | **`403`** | **FIXED** |
| **SEC-05** | `generateReferralQR` lacked referral affiliation authorization | **P1** | `200` | **`403`** | **FIXED** |
| **SEC-06** | `GET /api/screenings` and `/flagged` unscoped across hospitals for doctors | **P1** | `4 records` | **`0 records`** | **FIXED** |
| **SEC-07** | `GET /api/referrals` default view unscoped across hospitals for doctors | **P1** | `3 records` | **`0 records`** | **FIXED** |
| **SEC-08** | `GET /api/follow-ups/:id` and `PATCH /:id/attendance` lacked doctor authorization | **P1** | `200` | **`403`** | **FIXED** |
| **SEC-09** | `optionalAuthenticateToken` skipped `tokenVersion` revocation check on EMS routes | **P1** | `/ems-status=200` | **`403`** | **FIXED** |
| **SEC-10** | EMS QR PIN verification skipped consent revocation & `failedAttempts` lockout | **P1** | `failedAttempts=0` | **`failedAttempts=5`** | **FIXED** |
| **SEC-11** | `otpService.js` returned `devOtp` whenever `!emailSent` (even in production!) + `forgot-password` leaks `challengeId` existence | **P0** | `devOtp` exposed | `devOtp` **suppressed outside `test`/`SHOW_DEV_OTP=true`**; `challengeId` enumeration **OPEN (P2)** | **PARTIAL (P0 fixed)** |
| **SEC-12** | Unescaped `RegExp` in user directory, consent, notifications, monitoring, follow-ups | **P2** | `500` crash | **`200` literal match** | **FIXED** |
| **SEC-13** | `PUT /api/user/profile` changed `hospitalName` without triggering re-verification | **P1** | `VERIFIED` | **`RESUBMISSION_REQUIRED`** | **FIXED** |
| **SEC-14** | HTTP security headers (`nosniff`, `DENY`, `no-store`, `X-Request-Id`) | **P3** | Present | Present | **PASS** |
| **OPEN-1** | Hardcoded secret fallbacks (`JWT_SECRET`, `ENCRYPTION_KEY`, `OTP_SERVER_SECRET`); warn-only production startup (`index.js:13–22`) | **P1** | Open | Open | **OPEN** |
| **OPEN-2** | `frontend/src/services/api.js:1038–1041` silent offline mock fallback grants `VERIFIED` + verifier flag, stores unencrypted PHI in `localStorage`, fakes `POST /transfers` success | **P1** | Open | Open | **OPEN** |
| **OPEN-3** | `dispatchQR` optionally includes raw `pin` inside email/in-app notification body alongside share link (defeats out-of-band 2FA separation) | **P2** | Open | Open | **OPEN** |
| **OPEN-4** | `DELETE /api/user/profile` deletes accounts with zero audit log or open-referral integrity check | **P2** | Open | Open | **OPEN** |
| **OPEN-5** | Password policy allows 6-character minimum without complexity check (`authController.js:378`); no per-account brute-force lockout beyond IP limiter | **P2** | Open | Open | **OPEN** |
| **OPEN-6** | `CORS_ORIGIN` defaults to `'*'` in production if unset (`app.js:31–33`) | **P2** | Open | Open | **OPEN** |
| **OPEN-7** | `doctorProfileController.js:980` unsanitized `Content-Disposition` filename; `profilePhoto` accepts arbitrary URL/data URI | **P2** | Open | Open | **OPEN** |
| **OPEN-8** | Production `POST /api/auth/register` / `forgot-password` rely on SMTP delivery; no external secret manager or WAF evidence reviewed | **P2** | Open | Open | **OPEN** |

---

## G. Performance Assessment

**Methodology:** Controlled HTTP benchmark via Node `http.request` against ephemeral local Express + `MongoMemoryServer` (`127.0.0.1`), alternating `GET /api/health` and authenticated `GET /api/transfers/history/recent` (includes JWT DB check + `AuditLog.create()`). Single-machine Windows host — reflects single-node baseline, not multi-instance cloud latency.

| Concurrency | Requests | Wall (ms) | Throughput (RPS) | Error Rate | `/health` Avg / P95 (ms) | `/recent` Avg / P95 / P99 (ms) | RSS (MB) |
|---|---|---|---|---|---|---|---|
| **1** | 20 | 138 | 144.9 | 0% | 1.62 / 4.10 | 11.81 / 19.15 / 19.15 | 121.1 → 121.9 |
| **5** | 50 | 316 | 158.2 | 0% | 15.27 / 23.16 | 45.00 / 57.89 / 61.19 | 121.9 → 134.5 |
| **10** | 100 | 543 | 184.2 | 0% | 30.34 / 37.05 | 74.44 / 88.58 / 91.91 | 134.5 → 144.5 |
| **25** | 100 | 577 | 173.3 | 0% | 80.14 / 105.43 | 188.37 / 231.88 / 234.50 | 144.5 → 147.0 |
| **50** | 100 | 740 | 135.1 | 0% | 192.25 / 263.37 | 416.40 / 600.90 / 697.24 | 147.0 → 149.6 |

**Observations & Bottlenecks:**
- `0%` error rate across all concurrency tiers (`1..50`) with modest memory footprint (`<150 MB` RSS).
- Latency climbs steeply past `c=10` due to single-process Node + synchronous `AuditLog.create()` on every read of `/history/recent` + in-memory MongoDB contention.
- **Database Indexes:** All 10 core collections verified with compound indexes supporting rolling 48h queries (`{ issuerUserId: 1, submittedAt: -1 }`, `{ recipientUserIds: 1, submittedAt: -1 }`), referral lookups, monitoring alerts, and notification deduplication (`eventId` + recipient).
- **Frontend Bundle:** `2.76 MB` single JS bundle (`AppEntry-*.js`); Homepage cold load with local API measured `2,525 ms` (includes Expo Web boot + reload + auth verify). Code-splitting recommended for slower hospital Wi-Fi/tablet networks.
- **Scheduler Overlap:** `followUpSchedulerService.js` lacks the overlap guard (`isScanRunning`) present in `referralMonitoringService.js`.

---

## H. User Experience Assessment (Multi-Stakeholder Feedback)

Real-browser evidence collected at `1920×1080`, `1366×768`, `768×1024`, and `390×844` (`screenshots_audit/`):
- **Zero horizontal overflow** across all 4 viewports; **0 console errors**; **0 unlabeled clickables**; **0 undersized touch targets**.
- **Accessibility gap:** Homepage lacks semantic `<h1>` / `role="heading"` (`hasH1: false`).
- **UI defect found & fixed:** In `Old Transfers` (`TransferHistoryView.jsx`), long doctor email strings overlapped the `QR` button in the table row (`05_old_transfers_48h_1366x768.png`). Fixed with `overflow: 'hidden'`, `minWidth: 90`, `paddingRight: 12`, and `ellipsizeMode="tail"`.
- **Click efficiency:** Login/Homepage → `New Transfer` = **1 click**. Homepage → `Old Transfers` = **1 click**. Browser refresh returns to Homepage (`true`).

| Stakeholder | What Works Well | Friction / Gaps / Risks | Recommended Improvement |
|---|---|---|---|
| **Patient** | Clear neutral notifications; strong 48h privacy minimization; consent revocation invalidates QR. | No public self-registration portal (`INVALID_ROLE`); depends on internal creation. | Clarify patient portal scope & expose plain-language consent receipts. |
| **Referring Doctor** | Clean 4-card Homepage; 1-click blank `New Transfer`; single sticky submit button; auto-hover sidebar. | Emergency presets & NEWS2 unit ambiguity (°F vs °C). | Add explicit °C/°F unit selector & confirm draft discard flow. |
| **Receiving Specialist** | Strict lifecycle safeguards; explicit acknowledgement; reassigned removed doctor now blocked. | No WebSocket push for urgent incoming referrals (polling only); long doctor email clipped in table. | Add real-time push/SSE for emergency alerts; display doctor name instead of raw email. |
| **Nurse / Support** | N/A (role not modeled) | Cannot perform scoped triage/check-in without full doctor access. | Define explicit `nurse` RBAC role with least-privilege permissions. |
| **Hospital Admin** | Strong audit trail (`38` actions) and monitoring rule engine. | No `hospital_admin` role or cross-department SLA dashboard. | Build read-only institutional oversight view & exportable audit logs. |
| **Credential Verifier** | Anti-self-verification enforced; document privacy protected; re-verification triggered on both profile endpoints. | No official government medical-registry API check. | Clearly label verification as "Institutional Review" until registry integration exists. |
| **System Operator** | Clean zero-PHI `/api/health`, `X-Request-Id` correlation headers, graceful SIGTERM shutdown. | No scheduler heartbeat/freshness metric; warn-only prod secret checks; silent frontend mock fallback. | Fail closed on default secrets; expose scheduler last-run timestamps; disable silent mocks in prod. |

---

## I. Operational Incident Register

| ID | Scenario | Severity | Detected? | Expected vs Actual | Root Cause | Remediation / Status |
|---|---|---|---|---|---|---|
| **INC-01** | Unassigned emergency referral | CRITICAL | Jest (`referralMonitoring.test.js`) | Flag `ASSIGNMENT_DELAY` after 2h | Rule engine evaluates `createdAt` (script `updateOne` bypassed Mongoose timestamps) | Verified in Jest suite |
| **INC-02** | Delayed acknowledgement | HIGH | Jest | Flag `ACKNOWLEDGEMENT_DELAY` | Deterministic threshold rule | PASS |
| **INC-03** | Rejected referral unassigned | HIGH | Jest | Flag `REJECTION_UNASSIGNED` | Deterministic rule | PASS |
| **INC-04** | QR open after consent revoked | CRITICAL | Yes | `410 QR_EXPIRED` on validate; EMS also checked post-fix | Pre-fix EMS QR path lacked consent check | **FIXED & RETESTED** |
| **INC-05** | Follow-up reminder delivery & idempotency | MEDIUM | Yes | In-app idempotent (`0` dup on 2nd run) | No live SMTP/Twilio in staging | In-app PASS; external carrier pending config |
| **INC-06** | Monitoring service silently stops | HIGH | **NO** | Alert operator via heartbeat | No external scheduler healthcheck | **OPEN** |
| **INC-07** | Database/backend unreachable | CRITICAL | **FAIL** | Show explicit outage error | `api.js:1040` silent offline mock returns `success: true` | **OPEN — P1** |
| **INC-08** | Cross-patient IDOR (`pat10→pat100`) | CRITICAL | Yes | `403 Forbidden` | Substring `includes()` check | **FIXED & RETESTED (`403`)** |
| **INC-09** | Duplicate transfer (`Idempotency-Key`) | MEDIUM | Yes | Replay same `_id` | SHA-256 request hash check | PASS |
| **INC-10** | Cross-hospital unauthorized access | HIGH | Yes | `403` / `0` records | Missing scoping on 7 endpoints | **FIXED & RETESTED** |

---

## J. Defects and Corrections

### Modified Files (Local Patch — Not Yet Pushed)
- [backend/utils/escapeRegex.js](file:///c:/Users/clsid/MediForm/backend/utils/escapeRegex.js) *(new)* — shared literal regex escaper.
- [backend/middleware/authMiddleware.js](file:///c:/Users/clsid/MediForm/backend/middleware/authMiddleware.js) — exported `verifyJwtWithRevocation(token)` reusing DB `tokenVersion` check.
- [backend/routes/transferRoutes.js](file:///c:/Users/clsid/MediForm/backend/routes/transferRoutes.js) — `optionalAuthenticateToken` now enforces DB `tokenVersion` revocation (`SEC-09`).
- [backend/controllers/transferController.js](file:///c:/Users/clsid/MediForm/backend/controllers/transferController.js) — exact patient match (`SEC-01`), EMS doctor affiliation check (`SEC-02`), QR consent revocation + `failedAttempts` lockout (`SEC-10`), neonatal `age: 0` fix, removed duplicate local `escapeRegex`.
- [backend/controllers/qrController.js](file:///c:/Users/clsid/MediForm/backend/controllers/qrController.js) — `dispatchQR` issuer/recipient auth + `shareUrl` origin validation (`SEC-03`), regex escaping (`SEC-12`).
- [backend/controllers/referralController.js](file:///c:/Users/clsid/MediForm/backend/controllers/referralController.js) — exact patient match (`SEC-01`), strict assigned receiving-doctor lock (Scenario C), default hospital scoping on `getReferrals` (`SEC-07`), auth checks on `generateReferralQR` & `cancelReferral` (`SEC-04`/`SEC-05`).
- [backend/controllers/screeningController.js](file:///c:/Users/clsid/MediForm/backend/controllers/screeningController.js) — exact patient match (`SEC-01`), hospital/author scoping on `getAllScreenings` & `getFlaggedScreenings` (`SEC-06`), regex escaping.
- [backend/controllers/followUpController.js](file:///c:/Users/clsid/MediForm/backend/controllers/followUpController.js) — doctor authorization on `getFollowUpById` & `recordAttendance` (`SEC-08`), regex escaping.
- [backend/controllers/userController.js](file:///c:/Users/clsid/MediForm/backend/controllers/userController.js) — regex escaping (`SEC-12`), re-verification trigger on `hospitalName` change (`SEC-13`).
- [backend/controllers/monitoringController.js](file:///c:/Users/clsid/MediForm/backend/controllers/monitoringController.js) — regex escaping (`SEC-12`).
- [backend/controllers/authController.js](file:///c:/Users/clsid/MediForm/backend/controllers/authController.js) — reject any non-`'doctor'` registration role with `400 INVALID_ROLE`.
- [backend/services/otpService.js](file:///c:/Users/clsid/MediForm/backend/services/otpService.js) — suppress `devOtp` outside `NODE_ENV==='test'` or `SHOW_DEV_OTP==='true'` (`SEC-11`).
- [backend/services/notificationService.js](file:///c:/Users/clsid/MediForm/backend/services/notificationService.js) — regex escaping (`SEC-12`).
- [frontend/src/components/history/TransferHistoryView.jsx](file:///c:/Users/clsid/MediForm/frontend/src/components/history/TransferHistoryView.jsx) — prevent doctor email overlapping `QR` button.
- [backend/tests/auditSecurityHardening.test.js](file:///c:/Users/clsid/MediForm/backend/tests/auditSecurityHardening.test.js) *(new)* — 5 regression tests covering all fixed probes.

### Verification Results
- **Backend Jest Suite:** `14 passed, 14 total` | **`330 passed, 330 total`** (baseline `13/13, 325/325` + new `5/5`).
- **Simulation Probes:** Pre-fix `13/14 FAIL` → Post-fix **`1/14 FAIL`** (only `SEC-11` test-mode `devOtp` + open `forgot-password` `challengeId` enumeration).
- **Frontend Build (`npm run build:web`):** Exit `0` (`1,966` modules, `2.76 MB`).

---

## K. Remaining Limitations

1. Silent frontend offline mock fallback (`api.js:1038–1041`) can mask real server outages and store unencrypted PHI in `localStorage`.
2. Hardcoded fallback secrets (`JWT_SECRET`, `ENCRYPTION_KEY`, `OTP_SERVER_SECRET`) and warn-only production startup (`index.js:13–22`).
3. `forgot-password` leaks account existence via presence/absence of `challengeId` (`authController.js:357–364`).
4. Clinical NEWS2 discrepancies require clinician sign-off (°F vs °C mismatch, missing Air/O2 `+2`, missing SpO2 Scale 2, empty vitals scoring `0`, short allergy substring matching).
5. No `nurse`, `hospital_admin`, or `system_operator` roles/RBAC.
6. No real-time WebSockets / SSE / native push notifications (HTTP polling only).
7. No external monitoring heartbeat / dead-man's switch for schedulers; `followUpSchedulerService.js` lacks overlap mutex.
8. Live SMTP/Twilio gateways and official government medical-registry verification were not active/configured during testing.
9. `DELETE /api/user/profile` lacks audit logging and open-referral checks.
10. Minor UX/accessibility items: Homepage lacks semantic `<h1>` (`hasH1: false`); `2.76 MB` unsplit web bundle.

---

## L. Prioritized Recommendations

1. **Immediate (Before Pilot):**
   - Disable `handleOfflineMockFallback` in production builds; surface explicit offline banner & queue retry without faking `success: true` or persisting unencrypted PHI.
   - Fail closed on missing/default `JWT_SECRET`, `ENCRYPTION_KEY`, `OTP_SERVER_SECRET`, and `CORS_ORIGIN` when `NODE_ENV === 'production'`.
   - Fix `forgot-password` response uniformity (eliminate `challengeId` enumeration difference).
   - Remove optional raw `pin` inclusion from `dispatchQR` notification/email bodies.
   - Clinician sign-off on NEWS2 (°F conversion or °C-only enforcement, Air/O2 `+2`, SpO2 Scale 2, incomplete-vitals state, allergy word-boundary matching).
2. **Next Development Milestone:**
   - Add `nurse`, `hospital_admin`, and `system_operator` least-privilege roles.
   - Add `isRunning` mutex to `followUpSchedulerService.js` and expose scheduler last-tick timestamps on an operator-only health route.
   - Audit-log and guard `DELETE /api/user/profile` (soft-deactivate instead of hard delete).
   - Add semantic heading roles (`accessibilityRole="header"`) on Homepage & code-split heavy secondary views.
3. **Institutional & Clinical Governance:**
   - Formal clinical safety review (DCB0129/equivalent), legal consent/retention policy sign-off, penetration test in staging with real TLS/WAF/SMTP/Twilio, and load testing against clustered MongoDB Atlas.
4. **Scalability:**
   - Move `AuditLog` writes to async buffered queue on hot read paths; add WebSocket/SSE push for emergency referrals and EMS alerts; consider Redis-backed rate limiting & scheduler leader election for multi-instance deployment.

---

## M. Final Readiness Verdict

### **`DEVELOPMENT READY`**

**Why NOT `PILOT CANDIDATE` or `OPERATIONALLY VALIDATED` yet:**  
Core workflows, state transitions, consent enforcement, 48-hour data minimization, credential verification, and the 12 newly patched authorization/IDOR/revocation defects now pass **14/14 Jest suites (330/330 tests)** and build cleanly. However, **critical pre-pilot blockers remain open**: silent frontend offline mocking (`OPEN-2`), warn-only default secret fallbacks (`OPEN-1`), clinician-pending NEWS2 °F/°C and Air/O2 discrepancies, missing institutional roles (`nurse`/`admin`/`operator`), lack of external scheduler health monitoring, and untested production SMTP/Twilio/multi-instance cloud infrastructure. Closing items under **Immediate (Before Pilot)** will position MediFORM to move forward to a controlled, institutionally approved pilot review.
