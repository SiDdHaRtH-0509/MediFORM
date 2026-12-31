# MEDIFORM — PHASE 11.2B BASELINE INFRASTRUCTURE AUDIT

**Date:** 30 December 2026  
**Branch / Commit:** `main` @ `63725af` (uncommitted local modifications preserved; `0` staged files)  
**Environment:** Local workstation audit (read-only; zero production resources modified)

---

## 1. Available Provider Access & Local Tooling

| Tool / Provider | Status | Evidence |
|---|---|---|
| `git`, `node`, `npm` | Available | Installed locally |
| `docker` | Available | Docker Desktop binary present (not used to claim cloud deployment) |
| `vercel` CLI | `NOT_INSTALLED` | Absent from `PATH` |
| Vercel MCP (`get_auth_user`) | `UNAUTHORIZED` | `Unauthorized: rejected by transport` |
| `render` CLI | `NOT_INSTALLED` | Absent from `PATH` |
| `mongosh` / `atlas` CLI | `NOT_INSTALLED` | Absent from `PATH` |
| `gh` CLI | `NOT_INSTALLED` | Absent from `PATH` |
| Plugin account sign-ins | None | `No installed plugins declare account sign-ins.` |

**Impact:** Automated external provisioning or cloud deployment **cannot** be executed from this workstation without user-supplied provider accounts, authentication, and explicit billing/deployment approval.

---

## 2. Existing Deployment Files & Production Boundaries

| File | Current Target / Role | Production-Isolation Findings |
|---|---|---|
| `vercel.json` *(root)* | Vercel frontend build (`frontend/dist`) | Rewrites `/api/*` directly to **`https://mediform-backend.onrender.com/api/:path*`** (production!). Any preview built from this config hits production. |
| `frontend/vercel.json` | Vercel frontend build (`dist`) | Identical hardcoded rewrite to production backend. |
| `frontend/netlify.toml` | Alternate Netlify config | Identical hardcoded rewrite to production backend. |
| `backend/render.yaml` | Single Render web service (`mediform-backend`) | `NODE_ENV=production`, `PORT=10000`, `AES_SECRET_KEY`, `JWT_SECRET`, `OTP_SERVER_SECRET`, `MONGODB_URI`, `CORS_ORIGIN`. No staging service, no `numInstances: 2`, no `healthCheckPath`, no `SMTP_*`. |
| `backend/.env` | Local dev env *(values masked, never printed)* | `MONGODB_URI` = `[PLACEHOLDER]`, `JWT_SECRET` = `[SET_MASKED]` (len=34), `ENCRYPTION_KEY` = `[SET_MASKED]` (len=64), `SMTP_*` = `[SET_MASKED]` / `[PLACEHOLDER]`. Missing `NODE_ENV`, `OTP_SERVER_SECRET`, `CORS_ORIGIN`. |
| `backend/.env.example` | Reference example | Uses `ENCRYPTION_KEY` (consistent with `cryptoService.js`). |
| `.env.example` *(root)* | Legacy reference example | Uses `AES_SECRET_KEY` and `QR_TTL_MINUTES` (inconsistent naming). |
| `frontend/.env` / `.env.example` | Missing | Created `frontend/.env.staging.example` (public vars only). |

*Note: Existing production files (`vercel.json`, `frontend/vercel.json`, `backend/render.yaml`, `frontend/netlify.toml`, `backend/.env`) were left completely untouched.*

---

## 3. Staging Defects Discovered & Fixed Locally

1. **`envValidation.js` failed open under `NODE_ENV=staging`** → Updated to enforce fail-closed validation on both `production` and `staging`.
2. **`backend/app.js` CORS & HSTS disabled under `NODE_ENV=staging`** → Updated to enforce strict `CORS_ORIGIN` allowlist and HSTS in both `production` and `staging`.
3. **`backend/index.js` allowed placeholder / in-memory MongoDB fallback under `NODE_ENV=staging`** → Now throws in both `production` and `staging`.
4. **`cryptoService.js` skipped fail-closed key check under `NODE_ENV=staging`** → Now throws in both `production` and `staging`.
5. **Missing dedicated liveness (`/health`) & readiness (`/ready`) endpoints** → Added zero-PHI `/health`, `/ready`, and enhanced `/api/health` with sanitized email & SMS provider status.
6. **Frontend `api.js` silently fell back to production `CLOUD_API_FALLBACK` on network errors** → Blocked when `EXPO_PUBLIC_APP_ENV === 'staging'` or `EXPO_PUBLIC_API_URL` is explicitly set.
7. **Missing `MEDIFORM STAGING` environment banner** → Added amber `MEDIFORM STAGING — SYNTHETIC DATA ONLY` banner rendered strictly when `EXPO_PUBLIC_APP_ENV === 'staging'`.
8. **Stale scheduler owner mutation gap** → Added DB-backed `assertLeaseHeld()` fencing check inside `followUpSchedulerService.js` and `referralMonitoringService.js` mutation loops.

---

## 4. Missing Resources, Cost & Billing Considerations (Approval Required)

*No paid resources were created and no billing was enabled.*

| Resource | Recommended Option | Free vs Paid | Estimated Recurring Cost | Trial / Usage Notes |
|---|---|---|---|---|
| **Staging Frontend (Vercel)** | Separate Vercel project (`mediform-staging`) or staging branch using `frontend/vercel.staging.json` | Hobby (free, non-commercial) / Pro (paid) | \$0/mo (Hobby) or ~\$20/mo/seat (Pro) | Separate project avoids rewriting preview `/api/*` to production. |
| **Staging Backend — 2 Cloud Instances (Render)** | Separate Render Web Service (`mediform-backend-staging`) using `backend/render.staging.yaml`, `numInstances: 2` | **PAID** *(Render Free tier allows 1 sleeping instance only)* | ~\$7–\$25/mo **per instance** (~\$14–\$50/mo total for Starter/Standard x2) | Required for genuine cloud multi-instance scheduler testing (Gate G6/G7). |
| **Staging Database (MongoDB Atlas)** | Dedicated Atlas project/cluster (`mediform_staging`), **never** shared with production | M0 Free Tier available *(no SLA, limited connections/backups)*; M10+ Paid for automated backups & restore drills | \$0/mo (M0) or ~\$57+/mo (M10) | Automated backup/restore drill requires M2/M10+ or manual `mongodump` on M0. |
| **Dedicated Staging SMTP Sandbox** | Mailtrap / Brevo / SendGrid sandbox mailbox *(never prod SMTP)* | Free tier available | \$0/mo (sandbox limits: ~100–300 emails/day depending on provider) | Verify actual mailbox receipt; avoid sending to real user addresses. |
| **Carrier SMS (Twilio)** | **Not recommended / Not implemented** | N/A | \$0/mo | Keep truthful `SMS_NOT_CONFIGURED` status unless carrier SMS is explicitly requested. |

---

## 5. Deployment Blockers

1. No authenticated Vercel, Render, MongoDB Atlas, or staging SMTP credentials/access from this environment.
2. Explicit user approval required for **paid Render 2-instance plan** (and Atlas tier if automated backups are required).
3. Explicit user approval required before creating public cloud endpoints or changing provider settings.
