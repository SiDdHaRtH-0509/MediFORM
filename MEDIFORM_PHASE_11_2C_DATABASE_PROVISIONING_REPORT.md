# MEDIFORM — PHASE 11.2C DATABASE PROVISIONING REPORT

**Date:** 30 December 2026  
**Checkpoint B Status:** **`BLOCKED`** — No MongoDB Atlas access/credentials and no explicit provisioning approval yet.  
**Resource Provisioned:** **NONE** (no Atlas cluster created; zero production DB access).

---

## 1. Pre-Provisioning Seeder & Safeguard Audit (Completed Locally)

Inspected `backend/scripts/seedStagingHospitals.js`:

| Safeguard | Verified Result |
|---|---|
| Refuses `NODE_ENV === 'production'` | `PASS` (`seederHasProdRefusal: true`) |
| Refuses non-staging URI containing `prod`/`production` | `PASS` (`assertSafeStagingEnv`) |
| Requires runtime `STAGING_SEED_PASSWORD` (`>=12` chars) | `PASS` (no hardcoded password) |
| Zero destructive operations (`deleteMany`, `dropDatabase`, `dropCollection`) | `PASS` (`seederHasDestructiveOps: false`) |
| Idempotent (`findOne` before `create`) | `PASS` (verified in Phase 11.2B tests) |
| Synthetic `.invalid` emails & clearly labeled fixtures | `PASS` (`seederUsesSyntheticInvalidEmails: true`) |
| Seeds 3 synthetic hospitals (Central General, City Specialty, Regional Medical Centre) | `PASS` (verified locally on `MongoMemoryServer`) |

---

## 2. Proposed Staging Resource & Cost Estimate (Approval Required)

| Item | Proposed Setting | Tier | Est. Cost |
|---|---|---|---|
| Atlas Project / Cluster | `mediform-staging` (separate from prod) | M0 Free *(testing only; no automated backups)* OR M10+ Paid *(automated backups & restore drills)* | \$0/mo (M0) or ~\$57+/mo (M10) |
| DB User | Dedicated user scoped strictly to `mediform_staging` | Included | \$0 |
| Network Access | Restricted to Render staging outbound IPs + temporary admin IP | Included | \$0 |
| TLS | Enabled by default on `mongodb+srv://` | Included | \$0 |

---

## 3. Backup, Recovery & Cloud Checks (`NOT TESTED`)

- Cloud database connectivity, authentication, TLS handshake, unique constraints, multi-document transactions, hospital isolation on Atlas, and backup/restore drill are all **`NOT TESTED`** until Checkpoint B is unblocked and provisioned.
