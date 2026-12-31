# PHASE 11.3 — INFRASTRUCTURE DISCOVERY & DEPLOYMENT AUDIT REPORT

**Project:** MediFORM — Secure Hospital-to-Hospital Patient Referral, Clinical Handoff and Care Coordination Network  
**Date:** 30 December 2026  
**Existing Frontend URL:** `https://mediform-frontend-ochre.vercel.app/`  
**Repository:** `https://github.com/SiDdHaRtH-0509/MediFORM` (`main` @ `63725af`)  
**Execution Mode:** Read-only discovery, live public endpoint probes, bundle/header inspection, and evidence-based planning. **Zero provisioning, redeploys, DNS changes, billing, or Git commits/pushes/staging.**

---

## 1. Executive Summary

Live read-only probes revealed a **critical deployment drift**:

1. **Vercel Frontend IS LIVE (`200 OK`):** `https://mediform-frontend-ochre.vercel.app/` serves an Expo React Native Web bundle from Vercel's Mumbai (`bom1`) edge with HSTS enabled (`max-age=63072000; includeSubDomains; preload`). **Preserve this existing project — do not create a duplicate frontend.**
2. **Backend Host `mediform-backend.onrender.com` IS NOT RUNNING (`404`, `X-Render-Routing: no-server`):** Both direct probes (`/api/health`, `/health`, `/ready`) and proxied Vercel requests (`/api/health`) return `404` with Cloudflare/Render routing header **`X-Render-Routing: no-server`**. No active backend server is currently registered behind that hostname.
3. **Live Frontend Runs an Outdated Pre-Phase-10 Bundle:** Served bundle `AppEntry-d704a1a918f6d73acbf74672d0f65bba.js` (`2.76 MB`) differs from local `dist` (`AppEntry-89412f11cdcf395c2bbcd769078702b5.js`), has `0` matches for `NETWORK_UNAVAILABLE` / `EXPO_PUBLIC_ALLOW_OFFLINE_DEMO` / `MEDIFORM STAGING`, and is missing `CSP`, `X-Frame-Options`, `X-Content-Type-Options`, and `Referrer-Policy` headers on HTML.
4. **No Provider Admin Access Verified:** Vercel MCP returned `Unauthorized: rejected by transport`; `vercel`, `render`, `mongosh`, `atlas`, and `gh` CLIs are not installed locally. Public website availability does **not** prove account/admin permissions.

---

## 2. Stage A — Existing Deployment & Frontend Audit

| Check | Observed Evidence | Status |
|---|---|---|
| Public URL reachable | `GET https://mediform-frontend-ochre.vercel.app/` → **`200 OK`**, `Server: Vercel`, `X-Vercel-Id: bom1::...`, `X-Vercel-Cache: HIT` | `VERIFIED` |
| Framework & build | Expo `~52.0.0` / React Native Web `~0.19.13`; `npm run build:web` (`expo export -p web`) → `dist/` | `VERIFIED` |
| Vercel rewrite config | `vercel.json` & `frontend/vercel.json` rewrite `/api/*` → `https://mediform-backend.onrender.com/api/:path*` | `VERIFIED` |
| API proxy health | `GET https://mediform-frontend-ochre.vercel.app/api/health` → **`404` (`X-Render-Routing: no-server`)** | `VERIFIED` *(broken upstream)* |
| Compiled API URLs in live bundle | `http://localhost:5000/api`, `https://mediform-backend.onrender.com/api`, `https://mediform.health` | `VERIFIED` |
| Secrets in live bundle | `0` matches for `mongodb+srv://`, `JWT_SECRET`, `OTP_SERVER_SECRET`, `ENCRYPTION_KEY`, `AES_SECRET_KEY`, `SMTP_PASS`, `TWILIO_AUTH_TOKEN` | `VERIFIED` |
| Phase 10–11.2B deployed live? | **NO** — `NETWORK_UNAVAILABLE=0`, `MEDIFORM STAGING=0`, `EXPO_PUBLIC_ALLOW_OFFLINE_DEMO=0` in live bundle (`devOtp=13` UI references present) | `VERIFIED` *(outdated build)* |
| Frontend HTML security headers | `HSTS` present; **`Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy` absent** | `VERIFIED` *(gap)* |
| Vercel project settings / Git branch / env vars / auto-deploys | Cannot inspect (Vercel MCP `Unauthorized`; CLI not installed) | `NOT VERIFIED` |
| Staging vs production separation | Single Vercel rewrite config pointing to prod URL; no separate live staging URL verified | `NOT IMPLEMENTED` |

---

## 3. Backend Infrastructure Audit

- **Framework & Entry Point:** Express `^4.21.2` + Mongoose `^8.12.0` (`backend/index.js` + `backend/app.js`).
- **Configured Hosting Provider:** Render (`backend/render.yaml` declares single service `mediform-backend`, `NODE_ENV=production`, `PORT=10000`, `AES_SECRET_KEY`).
- **Live Reachability:** **`404 Not Found` with `X-Render-Routing: no-server`** across `/api/health`, `/health`, and `/ready` on `https://mediform-backend.onrender.com`. **No active cloud backend is currently running.**
- **Local Implementation (Verified locally in Phases 10–11.2C: `19/19` suites, `373/373` tests):**
  - Health & readiness: `GET /health` (liveness), `GET /ready` (readiness: DB + schedulers), `GET /api/health` (sanitized integration states).
  - CORS & security headers: Strict `CORS_ORIGIN` allowlist, `HSTS`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Cache-Control: no-store` on `/api/*`, `X-Request-Id`.
  - Fail-closed env validation: `envValidation.js` enforces secrets & CORS in `staging` and `production`.
  - Schedulers: In-process `followUpSchedulerService.js` + `referralMonitoringService.js` with MongoDB `SchedulerLease` + `fencingToken` + `nextEligibleAt` + `assertLeaseHeld()`.
  - Email / SMS: Nodemailer (`otpService.js`, sanitized logs, dev OTP strictly gated); **no Twilio/carrier SMS SDK** (`SMS_NOT_CONFIGURED` / `SMS_PROVIDER_UNAVAILABLE`).
  - Document storage: **No object storage (S3/R2/Cloudinary/Blob)**; uploads rely on JSON payloads (`MAX_JSON_BODY_SIZE=10mb`).
  - Logging / monitoring: Console logs only (no Sentry/Datadog/OpenTelemetry APM configured).
  - CI/CD: **`.github/` directory does not exist** — no GitHub Actions workflows.

---

## 4. MongoDB Infrastructure Audit

- **Local Dev Configuration:** `backend/.env` contains a **placeholder** `MONGODB_URI` (masked; not printed). Local development falls back to `MongoMemoryServer` when placeholder URI is detected.
- **Cloud Database Deployment:** **NOT VERIFIED** — no Atlas CLI/API access and no running cloud backend to confirm Atlas connectivity.
- **Connection Safety (Local Code):** `backend/index.js` enforces connection pool `minPoolSize: 5`, `maxPoolSize: 25`, `serverSelectionTimeoutMS: 5000`, `socketTimeoutMS: 45000`, and refuses placeholder URIs or silent in-memory fallback in `staging`/`production`.
- **Schema Indexes Inspected (15 models):**
  - `Transfer.js` (`12` index defs): `pid+isCurrent`, `issuerUserId+isCurrent`, `issuerUserId+submittedAt`, `recipientUserIds+submittedAt`, `submittedAt`. **Gap:** No index on `fh` / `th` (hospital filter queries).
  - `Referral.js` (`15` index defs): `receivingHospital+status`, `receivingDoctorId+status`, `patientId+status`, `sourceScreeningRef+status`. **Gap:** No index on `referringHospital`.
  - `SchedulerLease.js` (`4` index defs): `leaseName` (unique), `leaseUntil`, `nextEligibleAt`.
- **Hospital Tenant Isolation:** Enforced in backend controllers/middleware and tested locally across 3 synthetic hospitals (`phase11MultiHospital.test.js`). Live cloud DB isolation is `NOT VERIFIED`.
- **Backups & Restore Procedures:** **NOT VERIFIED** (no confirmed cloud Atlas cluster or restore drill).
- **Credential Exposure:** `0` tracked `.env` files; `0` `mongodb+srv://` URIs in Git-tracked files or frontend bundles.

---

## 5. Security Audit Summary

| Area | Local Code | Live Deployed | Finding |
|---|---|---|---|
| Frontend bundle secrets | `PASS` (`0` matches) | `PASS` (`0` matches) | No DB/JWT/OTP/SMTP/provider secrets exposed |
| Backend secret management | `PASS` (fail-closed) | `NOT VERIFIED` | Backend host returns `no-server` |
| Frontend HTML security headers | N/A | **`GAP`** | Missing `CSP`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy` |
| Offline mock fallback | `PASS` (gated off) | **`RISK`** | Outdated live bundle lacks `NETWORK_UNAVAILABLE` guard |
| CORS / Auth / QR / OTP / Isolation | `PASS` (373/373 local tests) | `NOT VERIFIED` | Awaiting live backend deployment |
| Sensitive-data logging | `PASS` (Phase 11.2A) | `NOT VERIFIED` | Live logs inaccessible |
| Upload storage | `GAP` | `NOT VERIFIED` | No encrypted object storage; JSON 10mb payload limit |
| Public DNS `mediform.health` | Observed A records `64.29.17.65`, `64.29.17.1` | Ownership `NOT VERIFIED` | Do not assume ownership without registrar/DNS proof |

---

## 6. Existing Infrastructure Readiness Table

| Component | Required Evidence | Status | Basis |
|---|---|---|---|
| **Vercel** | Existing project & live deployment | `PARTIALLY VERIFIED` | Public URL `200 OK` on `bom1`, but outdated bundle & no admin auth |
| **Backend provider (Render)** | Active service & configuration | `BLOCKED` | `mediform-backend.onrender.com` returns `404 X-Render-Routing: no-server`; no auth |
| **MongoDB** | Actual DB deployment & connectivity | `NOT VERIFIED` | Local `.env` is placeholder; Atlas unauthenticated; no live backend |
| **Email (SMTP)** | Provider & verified sending config | `NOT VERIFIED` | Local `.env` masked; live delivery untested; staging sandbox unset |
| **SMS** | Provider integration & delivery | `NOT IMPLEMENTED` | Zero Twilio/carrier SDK; truthful `SMS_NOT_CONFIGURED` status |
| **Scheduler** | Reliable execution & lease protection | `PARTIALLY VERIFIED` | Hardened & verified locally (2 OS procs + fencing); no cloud backend |
| **Storage** | Secure document storage strategy | `NOT IMPLEMENTED` | JSON payloads only (`10mb`); no S3/R2/Blob |
| **Monitoring** | Error & availability visibility | `NOT IMPLEMENTED` | Console logs + `/health`/`/ready` only; no external APM/alerting |
| **Backups** | Backup & restore evidence | `NOT VERIFIED` | No confirmed Atlas cluster or tested restore drill |
| **Staging** | Isolated staging environment | `NOT IMPLEMENTED` | Templates ready locally; nothing deployed |

---

## 7. Companion Deliverables

- [PHASE_11_3_VERIFIED_ARCHITECTURE.md](file:///c:/Users/clsid/MediForm/PHASE_11_3_VERIFIED_ARCHITECTURE.md)
- [PHASE_11_3_INFRASTRUCTURE_IMPLEMENTATION_PLAN.md](file:///c:/Users/clsid/MediForm/PHASE_11_3_INFRASTRUCTURE_IMPLEMENTATION_PLAN.md)
- [PHASE_11_3_INFRASTRUCTURE_GAP_REGISTER.md](file:///c:/Users/clsid/MediForm/PHASE_11_3_INFRASTRUCTURE_GAP_REGISTER.md)
- [PHASE_11_3_COST_AND_DEPENDENCY_ASSESSMENT.md](file:///c:/Users/clsid/MediForm/PHASE_11_3_COST_AND_DEPENDENCY_ASSESSMENT.md)

---

## 8. Final Verdict

### **`INFRASTRUCTURE PARTIALLY READY — ACTION REQUIRED.`**

**Evidence:** The existing Vercel frontend (`https://mediform-frontend-ochre.vercel.app/`) is live and healthy (`200 OK`) and local code/tests are thoroughly hardened (`19/19` suites, `373/373` tests). However, the configured backend hostname (`https://mediform-backend.onrender.com`) currently returns **`404 X-Render-Routing: no-server`**, the live frontend runs an **outdated pre-Phase-10 bundle** with missing HTML security headers, MongoDB Atlas/SMTP/provider admin access remain unverified, and object storage, monitoring, CI/CD, backups, and staging are not yet deployed.
