# MediFORM — Phase 11.1 Test Evidence Register

**Date:** 2026-12-30 | **Git State:** `main` @ `63725af` + local uncommitted changes (no commit/push/merge).

| Test ID | Objective | Env | Expected | Actual | Evidence | Status |
|---|---|---|---|---|---|---|
| P11.1-CFG-01 | Fail-closed startup (4 bad configs) | Local child process | Exit `1`, zero secret leak | All 4 exited `1`, `secretLeakedInLogs: false` | `phase11_evidence/phase11_1_checks.json` | **PASS** |
| P11.1-CFG-02 | Live cloud staging env vars | Cloud staging | Verified | No staging cloud access | `backend/render.yaml` | **BLOCKED** |
| P11.1-DB-01 | DB disconnect `/api/health` | Local Express | `503 DEGRADED_DB` | `503 DEGRADED_DB`, `disconnected` | `phase11_evidence/phase11_1_checks.json` | **PASS** |
| P11.1-DB-02 | Cloud staging DB + backup restore | Cloud Atlas | Verified | Placeholder `MONGODB_URI` | `backend/.env` check | **BLOCKED** |
| P11.1-SCH-01 | 2 OS-process atomic lease race | Local TCP MongoMemoryServer | 1 winner | `raceWinners: 1`, `failoverAfterExpiryAcquired: true` (`3114 ms`) | `phase11_evidence/phase11_1_checks.json` | **PASS** *(local)* |
| P11.1-SCH-02 | Offset-tick duplicate prevention & lease renewal | Local OS processes | Blocked within interval | `immediateReacquireAfterRelease: true`, no `renewLease()` | `schedulerLeaseService.js` | **FAIL (`P11.1-SEC-03`)** |
| P11.1-SCH-03 | Cloud 2-replica scheduler validation | Cloud staging | 2 replicas | Unavailable | `backend/render.yaml` | **BLOCKED** |
| P11.1-SMTP-01 | Unreachable SMTP handling (`NODE_ENV=production`) | Local `127.0.0.1:1` | No crash, no OTP leak | No crash, HTTP safe, **raw OTP printed to stdout!** | `task-890` stdout | **FAIL (`P11.1-SEC-01`)** |
| P11.1-SMTP-02 | Live staging SMTP inbox delivery | Staging SMTP | Delivered | Not contacted | Zero real emails sent | **NOT TESTED** |
| P11.1-SMS-01 | Twilio SDK implementation check | Source audit | SDK call exists | No `twilio` pkg/SDK; false label at line `1249` | `backend/package.json`, `transferController.js:1249` | **FAIL (`P11.1-SEC-02`)** |
| P11.1-SUITE-01 | Reconciled backend Jest regression | Local | All pass | `17/17` suites, `353/353` tests passed (`135.965 s`, unchanged since `task-847`) | `task-847` log | **PASS** |
| P11.1-BUILD-01 | Frontend web build + secret scan | Local | Exit `0`, `0` secrets | Exit `0` (`1,966` modules, `2.73 MB`), `0` matches | `task-800` + `Select-String` | **PASS** |
| P11.1-PERF-01 | Cloud staging load test | Cloud staging | Baseline | Local baseline only (`169.2 RPS` @ `c=50`) | `phase11_evidence/phase11_benchmark.json` | **BLOCKED** *(cloud)* |
| P11.1-GOV-01 | Clinician NEWS2/PEWS & RBAC sign-off | Governance | Signed off | Technical CDS done; sign-off pending | `MEDIFORM_PHASE_11_1_CLINICAL_GOVERNANCE_REGISTER.md` | **BLOCKED** |
