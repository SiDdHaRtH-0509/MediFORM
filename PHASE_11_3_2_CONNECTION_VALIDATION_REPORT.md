# PHASE 11.3.2 — CONNECTION VALIDATION REPORT

**Date:** 30 December 2026

| Validation Case | Status | Evidence |
|---|---|---|
| Valid Atlas staging credentials | **Blocked / Not cloud tested** | No Atlas cluster/credentials authenticated or provisioned |
| Invalid Atlas credentials | **Blocked / Not cloud tested** | Pending Atlas provisioning |
| Missing `MONGODB_URI` rejected | **Locally tested (`PASS`)** | `envValidation.js` + `phase11_2bStagingReadiness.test.js` |
| Placeholder / non-Mongo / loopback URI rejected | **Locally tested (`PASS`)** | `validateMongoDbUri()` verified (zero URI leak) |
| `/health` 200, `/ready` 200 when DB connected | **Locally tested (`PASS`)** | `phase11_2bStagingReadiness.test.js` |
| `/health` 200, `/ready` 503 (`DEGRADED_DB`) when DB unavailable | **Locally tested (`PASS`)** | Verified directly with `readyState: 0` (`leaksSecrets: false`) |
| DB restored reconnection | **Not cloud tested** | Deferred to Phase 11.3.3 live staging test |
| Least-privilege permission check | **Not cloud tested** | Pending Atlas DB user |
| Multi-hospital isolation (CGH, CSH, RMC) | **Locally tested (`PASS`)** / **Cloud pending** | `phase11MultiHospital.test.js` (passed on `mongoose@9.14.2`) |
