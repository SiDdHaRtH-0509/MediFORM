# PHASE 11.3 — EVIDENCE-BASED INFRASTRUCTURE IMPLEMENTATION PLAN

**Date:** 30 December 2026  
**Execution Status:** **PLAN ONLY — NO changes applied in Phase 11.3.**

---

## 1. Preserve Existing Vercel Deployment

- **Decision:** **Retain** the existing Vercel project serving `https://mediform-frontend-ochre.vercel.app/`. Do **not** create a duplicate frontend project solely for production.
- **Why updates are needed:**
  1. Currently deployed bundle (`AppEntry-d704a1a9...js`) predates Phases 10–11.2B (lacks `NETWORK_UNAVAILABLE` guard, `MEDIFORM STAGING` banner, honest SMS labels, PHI draft cleanup, NEWS2 fixes).
  2. Missing HTML security headers (`Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`).
  3. `/api/*` rewrite points to `mediform-backend.onrender.com`, which currently returns `404 X-Render-Routing: no-server`.
- **Expected impact / downtime:** Frontend static asset swap is atomic (zero downtime); API functionality is **already unavailable** (`404 no-server`) until the Render backend is restored/deployed.
- **Rollback strategy:** Instant Vercel deployment promotion rollback to previous deployment ID (`AppEntry-d704a1a9...js`).

---

## 2. Three Isolated Environments

| Dimension | Development | Staging | Production |
|---|---|---|---|
| **Frontend** | Local `expo start --web` | Vercel Preview / isolated staging env (`EXPO_PUBLIC_APP_ENV=staging`) | Existing Vercel project (`main` / prod branch) |
| **Backend** | Local `node index.js` (`PORT=5000`) | Render `mediform-backend-staging` (`singapore`, `2× Starter`, `NODE_ENV=staging`) | Render `mediform-backend` (`singapore`, `2× Standard`, `NODE_ENV=production`) |
| **Database** | `MongoMemoryServer` / local Mongo | Atlas `mediform_staging` (`ap-southeast-1`, M0/Flex, synthetic only) | Atlas `mediform_prod` (`ap-southeast-1`, M10+, PITR backups) |
| **Secrets** | Local `.env` (ignored by Git) | Unique staging `JWT_SECRET`, `OTP_SERVER_SECRET`, `ENCRYPTION_KEY` | Distinct production secrets (never shared with staging) |
| **Email** | Suppressed / optional `ALLOW_DEV_OTP_LOG=true` | Mailtrap/Brevo staging sandbox | Verified transactional provider + domain SPF/DKIM/DMARC |
| **SMS** | `SMS_NOT_CONFIGURED` | `SMS_NOT_CONFIGURED` | Deferred unless carrier adapter approved |
| **Data** | Synthetic only | Synthetic only (`seedStagingHospitals.js`) | Approved hospital data only after clinical governance sign-off |

---

## 3. Dependency-Ordered Implementation Roadmap

| Step | Action | Category | Dependencies | Approval Needed | Acceptance Criteria |
|---|---|---|---|---|---|
| **1** | Authenticate Vercel, Render, MongoDB Atlas | External access | Founder accounts | Yes | Live org/project permissions verified |
| **2** | Commit/push approved local Phases 10–11.2B changes to a dedicated staging branch | Change control | Founder code review | **Explicit Git approval** | Clean CI check (no secrets) |
| **3** | Pin `region: singapore` in `backend/render.staging.yaml` & add DB indexes (`Transfer.fh/th`, `Referral.referringHospital`) | Config / DB | Step 2 | Yes | Verified via Jest tests |
| **4** | Add frontend security headers (`CSP`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`) to Vercel config | Security | Step 2 | Yes | Live HTTP header check passes |
| **5** | Add minimal GitHub Actions CI (`.github/workflows/ci.yml`: `npm test`, `build:web`, secret scan) | CI/CD | Step 2 | Yes | Green workflow on PR |
| **6** | Provision Atlas `mediform_staging` (`ap-southeast-1`) + dedicated DB user + IP allowlist | Database | Steps 1, 3 | **Paid approval if Flex/M10** | TLS + auth + `seedStagingHospitals.js` verified |
| **7** | Provision Render `mediform-backend-staging` (`singapore`, `2× Starter`, `/ready`, Mailtrap/Brevo sandbox) | Backend | Steps 1, 3, 6 | **Paid approval (~\$14/mo)** | Both instances `200 /ready`; cloud scheduler failover passes |
| **8** | Configure existing Vercel project staging preview env (`EXPO_PUBLIC_APP_ENV=staging`, `EXPO_PUBLIC_API_URL`) and deploy staging preview | Frontend | Steps 4, 7 | Yes | Amber banner visible; API calls hit staging only |
| **9** | Execute live cloud staging validation (auth, SMTP receipt, 3-hospital isolation, consent revocation, 2-instance lease failover) | Validation | Steps 6–8 | Yes | All cloud gates pass with sanitized evidence |
| **10** | Add encrypted object storage (R2/S3 + signed URLs) & external error monitoring (Sentry/uptime) | Pre-pilot hardening | Step 9 | Budget approval | Document uploads off JSON body; alerts firing |
| **11** | Separate production deployment (`mediform-backend` + Atlas M10 + clinical governance sign-off) | Production | Steps 9–10 + governance | **Full institutional approval** | All clinical & infra gates `PASS` |

---

## 4. Next-Phase Entry Criteria (To Enter Implementation)

1. Founder confirms whether `mediform-backend.onrender.com` was deleted, renamed, paused, or never created under their Render account.
2. Authenticated access verified on **Vercel** (existing project), **Render**, and **MongoDB Atlas**.
3. Written approval for Git review/staging branch, monthly staging budget, Singapore region, and keeping in-process `SchedulerLease`.
