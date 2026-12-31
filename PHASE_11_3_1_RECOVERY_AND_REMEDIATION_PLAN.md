# PHASE 11.3.1 — RECOVERY AND REMEDIATION PLAN

**Date:** 30 December 2026  
**Final Verdict:** **`BACKEND RECOVERY BLOCKED — PROVIDER ACCESS REQUIRED.`**

---

## 1. Recovery Decision Path (Once Founder Checks Render Dashboard)

| What Founder Finds on Render | Recovery Action | Requires Approval? |
|---|---|---|
| **Service exists & is Suspended** | Resume service; inspect last deploy log; verify Atlas URI & required secrets (`JWT_SECRET`, `OTP_SERVER_SECRET`, `ENCRYPTION_KEY`, `CORS_ORIGIN`) before switching traffic | Yes (production resume) |
| **Service exists & failed deploy** | Read sanitized build/startup error (most likely missing fail-closed secret or `MONGODB_URI`); fix env vars or redeploy verified branch | Yes |
| **Service renamed (different `*.onrender.com` URL)** | Record new URL; do **not** create a duplicate; update rewrite/API env safely | Yes |
| **Service deleted or never existed under this account** | Only then approve provisioning a replacement `mediform-backend-staging` (`backend/render.staging.yaml`, `region: singapore`) first, verify end-to-end, then separately approve production | **Yes (paid plan + new service)** |

---

## 2. Ordered Remediation Sequence

1. **Founder Render check** (follow checklist in [PHASE_11_3_1_ORIGINAL_RENDER_SERVICE_INVESTIGATION.md](file:///c:/Users/clsid/MediForm/PHASE_11_3_1_ORIGINAL_RENDER_SERVICE_INVESTIGATION.md)).
2. **Founder MongoDB Atlas & Vercel auth** (confirm staging project `mediform-staging` + existing Vercel project `mediform-frontend-ochre.vercel.app`).
3. **Config alignment (after approval):** Pin `region: singapore` in `backend/render.staging.yaml`; add `CSP`, `X-Frame-Options`, `X-Content-Type-Options`, and `Referrer-Policy` headers in Vercel config; standardize `ENCRYPTION_KEY` naming for new deploys (keeping `AES_SECRET_KEY` compatibility fallback).
4. **Optional pre-production improvements:** Add `Transfer.fh`/`th` and `Referral.referringHospital` indexes; evaluate shared rate-limit store if strict global per-IP caps are required across 2 instances (`rateLimiter.js` currently uses per-instance `MemoryStore`); add `.github/workflows/ci.yml`.
5. **Deploy & validate staging first** (synthetic data only, Mailtrap/Brevo sandbox, 2 instances verifying cloud `SchedulerLease` failover), **then** plan updating the existing Vercel frontend so the live site no longer runs the outdated pre-Phase-10 bundle with active mock fallback.

---

## 3. Local Validation Executed in Phase 11.3.1

- **DB-disconnected readiness test (`supertest`, `readyState: 0`):** `GET /health` → **`200 ALIVE`**, `GET /ready` → **`503` (`ready: false`, `DEGRADED_DB`, `disconnected`)**, `GET /api/health` → **`503 DEGRADED_DB`**, `leaksSecrets: false`.
- **Full backend Jest suite (`cd backend; npm test`):** **`19/19` suites, `373/373` tests passed**, `0` failed, `0` skipped (`294.119 s`).
- **Cloud deployment tests:** **`NOT TESTED`** (blocked — `mediform-backend.onrender.com` returns `404 x-render-routing: no-server`).
- **Local code changes made in Phase 11.3.1:** **None.** Git index: `0` staged files (no commit/push).

---

## 4. Required Founder Decisions

1. What does the Render dashboard show for `mediform-backend` (exists / suspended / renamed / deleted / never existed)?
2. Confirm approval to authenticate Vercel, Render, and MongoDB Atlas and proceed to **Phase 11.3.2 / Staging Provisioning** (with chosen budget tier & Singapore region).
3. Confirm whether to retain in-process `SchedulerLease` (recommended) and defer object storage & carrier SMS until pre-pilot.

---

## 5. Final Verdict

### **`BACKEND RECOVERY BLOCKED — PROVIDER ACCESS REQUIRED.`**
