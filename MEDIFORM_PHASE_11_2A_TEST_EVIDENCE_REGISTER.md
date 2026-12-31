# MEDIFORM — PHASE 11.2A TEST EVIDENCE REGISTER

**Date:** 30 December 2026  
**Environment:** Local workstation (`Node.js` + `MongoMemoryServer` + Expo web bundler)  
**Data:** 100% synthetic test fixtures; zero production data; zero secrets printed

---

## 1. Summary Totals

| Verification Run | Command | Result | Details |
|---|---|---|---|
| Baseline reproduction (pre-fix) | `node -e ...` | Confirmed | `sec01_reproduced_prod_otp_stdout_leak: true`, `sec02_carrier_gateway_present: true`, `sec03_has_renewLease_export: false` |
| Focused Phase 11.2A suite | `npx jest tests/phase11_2aHardening.test.js --runInBand --detectOpenHandles --forceExit` | `PASS` | `1/1` suite, `13/13` tests passed (`8.299 s`) |
| 2-OS-process scheduler failover | `node scratch/phase11_2a_proc_test.js` | `PASS` | `14/14` checks passed (`pid 39584` vs `pid 12844`), `1` lease doc, `0` duplicate job outcomes |
| Full backend Jest regression | `cd backend; npm test` | `PASS` | `18/18` suites, `366/366` tests passed, `0` failed, `0` skipped (`163.114 s`) |
| Frontend production web build | `cd frontend; npm run build:web` | `PASS` | Exit code `0`, `1966` modules, `2.73 MB` bundle (`frontend/dist`) |
| Frontend bundle secret/label scan | PowerShell `Select-String` on `frontend/dist` | `PASS` | `frontend_dist_matches=0` |
| `CARRIER_GATEWAY` source scan | PowerShell `Select-String` (`backend/`, `frontend/src/`) | `PASS` | `0` matches outside tests/docs |
| Git staging check | `git diff --cached --name-only` | `PASS` | Empty (`0` staged files) |

---

## 2. Detailed Evidence Register

| Evidence ID | Test / Probe | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|
| `P11.2A-EV-01` | Pre-fix `P11.1-SEC-01` repro | Confirm prod stdout leak | `sec01_reproduced_prod_otp_stdout_leak: true` (5 lines captured, sentinel not printed) | Confirmed | Baseline run |
| `P11.2A-EV-02` | Pre-fix `P11.1-SEC-02` repro | Confirm misleading label w/o SDK | `sec02_carrier_gateway_present: true`, `sec02_twilio_dep_installed: false` | Confirmed | Baseline run |
| `P11.2A-EV-03` | Pre-fix `P11.1-SEC-03` repro | Confirm missing `renewLease()` | `sec03_has_renewLease_export: false` | Confirmed | Baseline run |
| `P11.2A-EV-04` | Dev OTP logging default off / explicit opt-in | Off by default; `[DEV_OTP_ONLY]` when `ALLOW_DEV_OTP_LOG=true` | Matched; target email never logged | `PASS` | `phase11_2aHardening.test.js` |
| `P11.2A-EV-05` | OTP suppressed in `test`, `staging`, `production`, `undefined` | Zero raw OTP even with flags set | Zero matches across all 4 environments; `devOtp === undefined` outside `test` | `PASS` | `phase11_2aHardening.test.js` |
| `P11.2A-EV-06` | SMTP failure (`127.0.0.1:1`) in `production` | No OTP/email leaked; error classified | Safe `[OTP_DELIVERY] FAILED` category logged; `SMTP_EAUTH`/`SMTP_TIMEOUT` classified | `PASS` | `phase11_2aHardening.test.js` |
| `P11.2A-EV-07` | `forgot-password` in `staging` + `getOtpSecret()` | Uniform payload, no OTP, throws on missing secret | `challengeId`/`devOtp` undefined; 0 six-digit codes logged; threw on missing secret | `PASS` | `phase11_2aHardening.test.js` |
| `P11.2A-EV-08` | `smsProviderService` unconfigured vs `TWILIO_ACCOUNT_SID` | `SMS_NOT_CONFIGURED` / `SMS_PROVIDER_UNAVAILABLE` | Matched; `delivered: false`, `submittedToCarrier: false`, never `CARRIER_GATEWAY` | `PASS` | `phase11_2aHardening.test.js` |
| `P11.2A-EV-09` | `POST /api/transfers/:id/emergency-sms` + retry + privacy | Idempotent in-app notice; no false `DELIVERED`; clean audit | 1 `EMERGENCY_SMS_PREPARED` notice; audit excludes phone/body; `smsDelivered: false` | `PASS` | `phase11_2aHardening.test.js` |
| `P11.2A-EV-10` | Lease acquire/renew/fencing/cooldown/failover unit tests | Atomic, ownership-checked, monotonic token, cooldown enforced | All assertions passed; `runCount: 3`, `fencingToken: 3` | `PASS` | `phase11_2aHardening.test.js` |
| `P11.2A-EV-11` | `createLeaseRenewer` lease-loss detection | Detects foreign takeover and calls `onLeaseLost` | `onLeaseLost('LEASE_EXPIRED_OR_NOT_OWNED')` fired; `isLost() === true` | `PASS` | `phase11_2aHardening.test.js` |
| `P11.2A-EV-12` | 2-OS-process concurrency + `SIGKILL` crash failover | 14 checks pass, 0 dup outcomes, 1 lease doc | `overallPassed: true`, `failoverDelayMs: 2317` (2000 ms TTL), `duplicateJobCount: 0` | `PASS` | `phase11_evidence/phase11_2a_scheduler_proc.json` |
| `P11.2A-EV-13` | Full backend Jest regression | All suites pass | `18/18` suites, `366/366` tests passed (`163.114 s`) | `PASS` | `npm test` |
| `P11.2A-EV-14` | Frontend web build + secret scan | Exit 0; 0 secrets/labels | Exported `1966` modules (`2.73 MB`); `frontend_dist_matches=0` | `PASS` | `npm run build:web` |
| `P11.2A-EV-15` | Cloud multi-instance staging validation | N/A in Phase 11.2A | Not performed (local-only scope) | `NOT TESTED` | Deferred to Phase 11.2B |
| `P11.2A-EV-16` | Live SMTP inbox delivery | N/A in Phase 11.2A | Not performed (local-only scope) | `NOT TESTED` | Deferred to Phase 11.2B |
| `P11.2A-EV-17` | Live Twilio/carrier SMS delivery | Not implemented | Twilio SDK not installed | `NOT TESTED` | Not implemented |

---

## 3. Regression Delta vs. Pre-Phase 11.2A Baseline

| Metric | Before Phase 11.2A | After Phase 11.2A | Delta |
|---|---|---|---|
| Jest test suites | `17` | `18` | `+1` (`phase11_2aHardening.test.js`) |
| Jest tests passed | `353` | `366` | `+13` |
| Jest tests failed / skipped | `0 / 0` | `0 / 0` | `0` |
| Frontend web bundle | `1966` modules (`2.73 MB`) | `1966` modules (`2.73 MB`) | Exit `0`, `0` secret matches |
