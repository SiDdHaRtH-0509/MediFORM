# MediFORM — Phase 11 Test Evidence Register

**Date:** 2026-12-30  
**Base Register:** [MEDIFORM_TEST_EVIDENCE_REGISTER.md](file:///c:/Users/clsid/MediForm/MEDIFORM_TEST_EVIDENCE_REGISTER.md)

| Evidence ID | Scope | Expected | Actual | Result | Source |
|---|---|---|---|---|---|
| P11-MH-01 | 3-hospital routine referral + Hospital C isolation + non-consented Hospital B block | `201/200` authorized, `403/0` unauthorized | Exact match | **PASS** | `phase11MultiHospital.test.js` |
| P11-MH-02 | Emergency referral + reassignment blocks removed specialist | `403` old, `200` new | `403` old, `200` new | **PASS** | `phase11MultiHospital.test.js` |
| P11-MH-03 | Idempotent retry + 48h 4-field minimal archive | 1 record, 4 keys only | 1 record, 4 keys only | **PASS** | `phase11MultiHospital.test.js` |
| P11-MH-04 | 2-instance MongoDB atomic `SchedulerLease` competition & expiry failover | 1 winner, no steal, failover succeeds | 1 winner, steal `false`, failover `true`, `runCount: 2` | **PASS** | `phase11MultiHospital.test.js` |
| P11-MH-05 | Consent revocation mid-transfer across hospitals | QR `410`, GET `403` | QR `410`, GET `403` | **PASS** | `phase11MultiHospital.test.js` |
| P11-PERF-01 | Mixed 3-hospital benchmark (`c = 5..50`) | `0%` errors, `0` dups | `0%` errors, `0` dups, `169.2 RPS` @ `c=50` | **PASS** | `phase11_evidence/phase11_benchmark.json` |
| P11-UI-01 | Responsive screenshots (`1920`, `1366`, `768`, `390`) | Zero overflow | Verified & copied to `phase11_evidence/` | **PASS** | `phase11_evidence/*.png` |
| P11-SUITE-01 | Full backend Jest suite (`17` suites) | All pass | **17/17 suites, 353/353 tests passed (0 skipped, 0 failed, 135.965 s)** | **PASS** | `npm test` (`task-847`) |
| P11-EXT-01 | Live SMTP / Twilio / cloud staging delivery | Verified delivery | Credentials unavailable | **NOT TESTED** | Local isolated env |
| P11-ROLE-01 | `nurse`, `hospital_admin`, `system_operator` workflows | Role-scoped access | Not implemented in schema (`400 INVALID_ROLE`) | **BLOCKED** | Institutional RBAC policy |
| P11-CLIN-01 | Qualified clinical sign-off on NEWS2/CDS + pediatric PEWS | Sign-off doc | Technical fixes done; clinician sign-off pending | **BLOCKED** | Clinical governance |
