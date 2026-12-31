# MEDIFORM — PHASE 11.2C FRONTEND DEPLOYMENT REPORT

**Date:** 30 December 2026  
**Checkpoint F Status:** **`BLOCKED`** — Vercel CLI not installed, Vercel MCP returned `Unauthorized: rejected by transport`, and no explicit deployment approval granted.  
**Cloud Project Provisioned:** **NONE** (production Vercel frontend untouched).

---

## 1. Staging Template Pre-Deployment Verification

| Check | File | Result |
|---|---|---|
| Valid JSON rewrite configuration | `frontend/vercel.staging.json` | `PASS` (`vercelStagingValidJson: true`) |
| Does NOT point to production backend (`mediform-backend.onrender.com`) | `frontend/vercel.staging.json` | `PASS` (`vercelStagingPointsToProd: false`) |
| Active env keys contain public vars only (`EXPO_PUBLIC_APP_ENV`, `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_ALLOW_OFFLINE_DEMO`) | `frontend/.env.staging.example` | `PASS` (`frontendEnvActiveHasBackendSecret: false`) |
| `MEDIFORM STAGING — SYNTHETIC DATA ONLY` banner guarded strictly by `EXPO_PUBLIC_APP_ENV === 'staging'` | `frontend/App.js` | `PASS` (verified in Phase 11.2B) |
| Silent fallback to production `CLOUD_API_FALLBACK` disabled in `staging` | `frontend/src/services/api.js` | `PASS` (verified in Phase 11.2B) |
| Production `vercel.json` preserved intact | `vercel.json` | `PASS` (`prodConfigsIntact: true`) |

---

## 2. Proposed Resource & Cost Estimate

| Provider | Resource | Plan | Est. Cost | Billing Note |
|---|---|---|---|---|
| Vercel | `mediform-staging` (separate project) | Hobby (non-commercial) or Pro | \$0/mo (Hobby) or ~\$20/mo/seat (Pro) | Must be a separate project so production rewrites in `vercel.json` are never inherited. |

---

## 3. Cloud Verification Status (`NOT TESTED`)

Staging URL load, staging-only API routing, auth redirect flow, dashboard navigation, zero production data visibility, and live browser bundle inspection remain **`NOT TESTED`** until Checkpoint F is approved and deployed.
