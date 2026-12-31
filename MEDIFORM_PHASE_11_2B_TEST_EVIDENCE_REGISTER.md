# MEDIFORM — PHASE 11.2B TEST EVIDENCE REGISTER

**Date:** 30 December 2026  
**Scope:** Local staging-isolation hardening, readiness probes, mutation-boundary fencing, synthetic seeder, and frontend build.  
**Cloud tests:** Not executed (no provider credentials/approval; explicitly marked `BLOCKED` or `NOT TESTED`).

---

## 1. Test Runs Recorded

| Run | Command | Result | Details |
|---|---|---|---|
| Full backend Jest suite (initial) | `cd backend; npm test` | `18/19` suites (`372/373` tests) | Single casing mismatch in `envValidation.js` (`PRODUCTION` vs `/Production/`) in `phase10Hardening.test.js:73` (`154.048 s`) |
| Targeted rerun after casing fix | `npx jest tests/phase10Hardening.test.js tests/phase11_2bStagingReadiness.test.js --runInBand --detectOpenHandles --forceExit` | **`PASS`** (`2/2` suites, `20/20` tests) | `phase10Hardening.test.js` (`13.956 s`) + `phase11_2bStagingReadiness.test.js` (`6.701 s`) = `20.857 s` |
| Effective local baseline | Combined verified results across all 19 suites | **`PASS`** (`19/19` suites, `373/373` tests) | `0` unresolved failures, `0` skipped |
| Frontend production web build | `cd frontend; npm run build:web` | **`PASS`** | Exit code `0`, `1966` modules, `2.73 MB` (`frontend/dist`) |
| Frontend bundle secret scan | PowerShell `Select-String` on `frontend/dist` | **`PASS`** | `frontend_dist_matches=0` |
| Git staging check | `git diff --cached --name-only` | **`PASS`** | `0` staged files |

---

## 2. Detailed Evidence Table

| Evidence ID | Test / Check | Expected | Actual | Result |
|---|---|---|---|---|
| `P11.2B-EV-01` | Local provider/CLI availability audit | Identify actual provider access | `vercel`/`render`/`mongosh`/`atlas`/`gh` not installed; Vercel MCP `Unauthorized` | Confirmed |
| `P11.2B-EV-02` | Production config inspection | Confirm prod isolation hazards | `vercel.json`, `frontend/vercel.json`, `frontend/netlify.toml` rewrite `/api/*` to prod | Confirmed |
| `P11.2B-EV-03` | `envValidation.js` strict staging checks | Reject weak/default secrets & wildcard CORS in `staging` | `valid: false`, throws `Staging environment validation failed` | `PASS` |
| `P11.2B-EV-04` | `cryptoService.js` fail-closed in `staging` | Throw on missing key | Threw cleanly | `PASS` |
| `P11.2B-EV-05` | `app.js` CORS/HSTS + `index.js` Mongo guard | Strict CORS/HSTS in `staging`; forbid placeholder URI/memory fallback | Verified in source & test | `PASS` |
| `P11.2B-EV-06` | `api.js` prod fallback block + `App.js` banner | Block prod fallback in `staging`; amber `MEDIFORM STAGING` banner | Verified in source & clean web build | `PASS` |
| `P11.2B-EV-07` | `GET /health`, `/ready`, `/api/health` | Zero-PHI liveness (`200`), readiness (`200`/`503`), sanitized integrations | All assertions passed; zero secrets/URIs exposed | `PASS` |
| `P11.2B-EV-08` | `assertLeaseHeld()` mutation fencing | Abort follow-up & monitoring mutations when lease stolen mid-cycle | `abortedForLeaseLoss: true`; `FollowUp` & `MonitoringAlert` untouched | `PASS` |
| `P11.2B-EV-09` | `seedStagingHospitals.js` safety & idempotency | Refuse `production` / non-staging URIs; seed 3 hospitals idempotently | Refused unsafe envs; seeded 5 synthetic accounts idempotently | `PASS` |
| `P11.2B-EV-10` | `frontend/dist` secret & label scan | `0` backend secrets or `CARRIER_GATEWAY` | `frontend_dist_matches=0` | `PASS` |
| `P11.2B-EV-11` | Cloud Vercel staging deployment | Independent staging URL | Not provisioned (no auth/approval) | `BLOCKED` |
| `P11.2B-EV-12` | Cloud Render 2-instance staging deployment | Instance A + Instance B on Atlas | Not provisioned (paid plan approval + auth required) | `BLOCKED` |
| `P11.2B-EV-13` | Cloud MongoDB Atlas staging cluster | Dedicated cluster + restore drill | Not provisioned (auth/tier approval required) | `BLOCKED` |
| `P11.2B-EV-14` | Dedicated staging SMTP delivery test | Inbox receipt confirmed | Not provisioned (no staging SMTP creds) | `BLOCKED` |
