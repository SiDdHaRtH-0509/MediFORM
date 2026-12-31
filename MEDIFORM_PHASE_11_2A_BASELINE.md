# MEDIFORM — PHASE 11.2A BASELINE

**Date:** 30 December 2026  
**Scope:** Stage Zero inspection and safe defect reproduction prior to code edits  
**Branch / Commit:** `main` @ `63725af` (uncommitted local modifications preserved; `0` staged files)  
**Environment:** Local workstation (`Node.js` runtime, isolated synthetic reproduction)  
**Git / Data / Cloud Policy:** NO commit, NO push, NO merge, NO staging, NO cloud deployment, NO production data

---

## 1. Repository State (Pre-Edit Snapshot)

- **Tracked modified files:** `29` (preserved verbatim from prior completed phases)
- **Staged files:** `0`
- **Untracked files:** Existing Phase 10 / 10.1 / 11 / 11.1 reports, `phase11_evidence/`, new backend config/models/services/tests/utils, and user demo media (`.pptx`, `.mp4`, `.srt`, `.txt`) — all preserved untouched.
- **No `twilio` dependency** in `backend/package.json` (`dependencies` contains: `bcryptjs`, `cors`, `dotenv`, `express`, `express-rate-limit`, `jsonwebtoken`, `lz-string`, `mongoose`, `nodemailer`).

---

## 2. Inspected Files & Baseline Findings

### 2.1 `P11.1-SEC-01` — OTP Exposure via Stdout Logging

- **File:** `backend/services/otpService.js`
- **Root cause (lines 40, 106–112):**
  ```js
  const env = process.env.NODE_ENV || 'development';
  ...
  if (env !== 'test') {
    console.log(`========================================`);
    console.log(`[DEV OTP SERVICE] Target: ${identifier}`);
    console.log(`[DEV OTP SERVICE] Purpose: ${purpose}`);
    console.log(`[DEV OTP SERVICE] OTP Code: ${otp}`);
    console.log(`========================================`);
  }
  ```
  1. **Fail-open default:** Missing/undefined `NODE_ENV` defaults to `'development'`, triggering OTP logging.
  2. **Production & staging leak:** Because the condition only checks `env !== 'test'`, both `staging` and `production` print the raw 6-digit OTP to stdout whenever SMTP is not configured or SMTP delivery fails.
  3. **No explicit opt-in flag:** Development logging has no dedicated `false`-by-default switch.
  4. **Additional hardening observation (line 157):**
     `devOtp: (process.env.SHOW_DEV_OTP === 'true' || process.env.NODE_ENV === 'test') ? rawOtp : undefined`
     If `SHOW_DEV_OTP=true` were ever accidentally set in `staging` or `production`, `rawOtp` would be returned in the API response payload.
  5. **SMTP log metadata (lines 99, 102):** Logs raw recipient email (`identifier`) and raw `err.message`; should be sanitized to safe metadata (purpose, delivery status, sanitized error category/code) without exposing target email or OTP values.
- **Safe reproduction (sentinel OTP, stdout captured, OTP never printed):**
  - `NODE_ENV=production`, SMTP env vars unset, sentinel OTP passed to `sendOTP()`.
  - Result: `sec01_reproduced_prod_otp_stdout_leak: true`, `sec01_sendOtp_returned: false`, `sec01_captured_lines_count: 5`.
- **Repo-wide logging audit (`backend/` and `frontend/src/`, excluding `node_modules`, `dist`, `tests`):**
  - No other controller or service logs raw OTP codes, PINs, passwords, or reset tokens.
  - `backend/controllers/authController.js` already returns uniform `forgot-password` responses outside `NODE_ENV=test` and does not log OTP/password values.
  - `backend/controllers/qrController.js:828` logs only `mailErr.message` when QR dispatch email fails (no raw PIN or token).
  - `backend/services/notificationService.js`, `auditService.js`, `consentService.js`, `followUpSchedulerService.js`, and `referralMonitoringService.js` log operational error messages only.

### 2.2 `P11.1-SEC-02` — Misleading `CARRIER_GATEWAY` SMS Capability Label

- **File:** `backend/controllers/transferController.js` (`sendEmergencySms`, lines 1151–1258)
- **Root cause (line 1249):**
  ```js
  gatewayMode: process.env.TWILIO_ACCOUNT_SID ? 'CARRIER_GATEWAY' : 'NATIVE_SMS_BRIDGE_AND_IN_APP',
  ```
  1. Setting `TWILIO_ACCOUNT_SID` causes the endpoint to report `gatewayMode: 'CARRIER_GATEWAY'` even though `twilio` is **not** installed and **zero** carrier SMS SDK/REST/callback code exists anywhere in the repository.
  2. Lines 1224–1226 create an in-app notification titled `Emergency SMS Sent` with `notificationType: 'EMERGENCY_SMS_SENT'` even though the backend only logs an incident message, creates an in-app notice, and returns an `sms:` URI for the client device.
  3. Line 1233 writes `EMERGENCY_SMS_DISPATCHED` without distinguishing server-side SMS submission (`NOT_SENT`) from client-side native SMS handoff (`smsUri`).
  4. `frontend/src/components/emergency/EMSTelemetryDashboard.jsx:152` displays `Emergency SMS logged for ... Opening SMS app...` (accurately describes opening the local app, though it should stay consistent with server `deliveryStatus` and `smsDelivered: false`).
  5. `frontend/src/services/api.js:920–938` contains the gated dev-only offline fallback handler for `/emergency-sms` which omits accurate provider status fields (`smsDelivered: false`, `deliveryStatus`).
- **Safe reproduction:**
  - `sec02_carrier_gateway_present: true`
  - `sec02_twilio_dep_installed: false`
- **Classification of `CARRIER_GATEWAY`:** Misleading display/API label for a **non-existent** integration.

### 2.3 `P11.1-SEC-03` — Distributed Scheduler Lease Renewal, Cooldown & Timing Gaps

- **Files:**
  - `backend/models/SchedulerLease.js`
  - `backend/services/schedulerLeaseService.js`
  - `backend/services/followUpSchedulerService.js`
  - `backend/services/referralMonitoringService.js`
- **Current lease model (`SchedulerLease`):**
  - Fields: `leaseName` (unique), `ownerId`, `leaseUntil`, `heartbeatAt`, `lastRunStartedAt`, `lastRunFinishedAt`, `lastRunStatus` (`IDLE|RUNNING|SUCCESS|ERROR`), `runCount`, `timestamps`.
  - Exports: `DEFAULT_INSTANCE_ID`, `acquireLease`, `releaseLease`, `getLeaseStatus`.
- **Root causes reproduced / inspected:**
  1. **Missing `renewLease()`:** `sec03_has_renewLease_export: false`. Long-running cycles exceeding `ttlMs` cannot atomically extend ownership, allowing a second instance to take over while the first is still running.
  2. **Immediate re-acquisition after `releaseLease()`:** `releaseLease()` sets `leaseUntil: now` with no DB-persisted cooldown (`nextEligibleAt`). A second instance running on an offset tick can immediately acquire the lease and re-execute within the same scheduled interval.
  3. **No fencing token:** `acquireLease()` / `releaseLease()` match only `ownerId` (no monotonic `fencingToken`). A stale owner cannot be distinguished from a newer acquisition by the same process/owner ID or delayed in-flight call.
  4. **No renewal timer or shutdown release in callers:** `followUpSchedulerService.js` and `referralMonitoringService.js` do not periodically call `renewLease()` during execution, do not check lease-loss status, and `stopFollowUpScheduler()` / `stopMonitoringScheduler()` only clear the interval timer without releasing a held lease.
- **Note on existing tests:**
  - `backend/tests/phase11MultiHospital.test.js` lines 191–215 test concurrent acquisition, steal prevention, failover after expiry (`+31000 ms` with `30000 ms` TTL), and `releaseLease` updating `lastRunStatus: 'SUCCESS'` and `runCount: 2`. All new parameters (`fencingToken`, `cooldownMs`, `nextEligibleAt`) must remain backwards-compatible with these callers!

---

## 3. Narrowly Scoped Execution Plan

1. Fix `P11.1-SEC-01` in `backend/services/otpService.js` (strict `development` + `ALLOW_DEV_OTP_LOG === 'true'` opt-in, guard `SHOW_DEV_OTP` to `development` only, sanitize SMTP logs).
2. Fix `P11.1-SEC-02` in `backend/controllers/transferController.js` (accurate provider status via small helper, remove `CARRIER_GATEWAY`, explicit `smsDelivered: false` & `deliveryStatus`, update notification wording accurately, mirror status fields in `api.js` dev-only stub and `EMSTelemetryDashboard.jsx` feedback). Do **not** install Twilio.
3. Fix `P11.1-SEC-03` in `SchedulerLease.js`, `schedulerLeaseService.js`, `followUpSchedulerService.js`, and `referralMonitoringService.js` (monotonic `fencingToken`, atomic ownership-checked `renewLease()`, DB-backed `nextEligibleAt` cooldown on `releaseLease()`, periodic renewal timer during ticks with lease-loss detection, safe shutdown release).
4. Add focused regression suite `backend/tests/phase11_2aHardening.test.js` covering all 3 fixes.
5. Run genuine 2-OS-process concurrency + failover script saving sanitized evidence to `phase11_evidence/phase11_2a_scheduler_proc.json`.
6. Run full Jest suite (`npm test`) and frontend production build (`npm run build:web`), then inspect `git status` and `git diff`.
7. Write remaining 5 Phase 11.2A deliverables and stop (no commit, no push, no Phase 11.2B).
