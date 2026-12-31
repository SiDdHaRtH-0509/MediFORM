# PHASE 11.2C.1 — PROVIDER AUTHENTICATION AND INFRASTRUCTURE AUTHORISATION REPORT

**Project:** MediFORM — Secure Hospital-to-Hospital Patient Referral, Clinical Handoff and Care Coordination Platform  
**Date:** 30 December 2026  
**Execution Mode:** Read-only inspection, authentication verification, security audit, and infrastructure authorisation review  
**Cloud Provisioning / Billing / DNS / Production Changes:** **NONE**  
**Git Policy:** No staging (`0` staged files), no commit, no push, no pull request, no deleted/modified application files

---

## 1. Executive Summary

A fresh read-only inspection confirmed that **none of the three target cloud providers (Vercel, Render, MongoDB Atlas) is authenticated** from this workstation. Therefore, account/team/project permissions, existing resource conflicts, region quotas, and billing plans could **not** be independently verified against live provider APIs.

Local staging configurations, secret hygiene, and repository boundaries were verified clean (`0` tracked `.env` files, `0` secret-pattern matches in Git-tracked files, `0` backend secrets in `frontend/src` or `frontend/dist`, production configs untouched). Two configuration alignment gaps were documented for **Phase 11.3**: `backend/render.staging.yaml` does not yet explicitly pin `region: singapore` (defaults to US Oregon if omitted), and no dedicated object-storage provider exists yet for credential document uploads (currently JSON body up to `10mb`).

**Final Verdict:** **`BLOCKED — PROVIDER AUTHENTICATION INCOMPLETE.`**

---

## 2. Repository Inspection Findings

- **Branch / Commit:** `main` @ `63725af` (`origin`: `https://github.com/SiDdHaRtH-0509/MediFORM.git`)
- **Working Tree:** `101` status entries (`32` modified tracked files, **`0` staged files**); prior phase work and demo media preserved untouched.
- **Verified Files on Disk:**
  - `backend/render.staging.yaml`: Exists (`NODE_ENV=staging`, `numInstances: 2`, `healthCheckPath: /ready`, zero prod URIs).
  - `frontend/vercel.staging.json`: Exists (valid JSON, zero prod backend URLs).
  - `backend/.env.staging.example`: Exists (placeholders only, `ALLOW_DEV_OTP_LOG=false`).
  - `frontend/.env.staging.example`: Exists (active keys are public `EXPO_PUBLIC_*` only).
  - `.env.example` *(root)* & `backend/.env.example`: Exist (note minor naming drift: root uses `AES_SECRET_KEY` / `QR_TTL_MINUTES`, backend uses `ENCRYPTION_KEY` / `QR_SHARE_TTL_MINUTES`).
  - `backend/scripts/seedStagingHospitals.js`: Exists (refuses `production` and non-staging URIs, zero destructive ops, synthetic `.invalid` emails).
  - Production files (`vercel.json`, `frontend/vercel.json`, `frontend/netlify.toml`, `backend/render.yaml`): Exist and untouched.
  - Latest prior report: `MEDIFORM_PHASE_11_2C_FINAL_REPORT.md` exists.
- **Health / Readiness Endpoints:** `GET /health` (liveness), `GET /ready` (readiness: DB + schedulers), and `GET /api/health` (detailed sanitized status) exist in `backend/app.js`.
- **Object Storage Check:** Zero S3 / Cloudflare R2 / Cloudinary / Vercel Blob SDK or config found in `backend/` or `frontend/src/`. Uploads currently use JSON (`MAX_JSON_BODY_SIZE=10mb`).
- **Domain References Check:** Code defaults `APP_PUBLIC_URL` to `https://mediform.health` (`qrController.js`, `referralController.js`, `QRGeneratorModal.jsx`, `api.js`, `qrShareUtils.js`), while prior live demo URL used `mediform-frontend-ochre.vercel.app`. No DNS/ownership records exist in the repository.

---

## 3. Vercel Authentication Results

- **Authentication Status:** `NOT_AUTHENTICATED`
- **Account / Team Access Status:** `PERMISSION_MISSING` (cannot query)
- **Project Access Status:** `PERMISSION_MISSING` (cannot verify whether `mediform-frontend` or `mediform-staging` exists, repository linkage, env management, or custom-domain rights)
- **Observed Evidence:**
  - `vercel` CLI: `NOT_INSTALLED`
  - `~/.vercel`: `False`, `%APPDATA%\com.vercel.cli`: `False`
  - `VERCEL_TOKEN`: `UNSET`
  - Vercel MCP `get_auth_user`: `Unauthorized: rejected by transport`
  - `list_plugin_accounts`: `"No installed plugins declare account sign-ins."`
- **Billing / Plan Note:** Separate staging project recommended (Hobby free tier for non-commercial only; Pro required for team collaboration / commercial usage). Not verified against live account.
- **Deployment Performed:** None.

---

## 4. Render Authentication Results

- **Authentication Status:** `NOT_AUTHENTICATED`
- **Workspace / Service / Blueprint / Env Permissions:** `PERMISSION_MISSING` (cannot query)
- **Observed Evidence:**
  - `render` CLI: `NOT_INSTALLED`
  - `~/.render`: `False`
  - `RENDER_API_KEY`: `UNSET`
  - No Render plugin/MCP installed.
- **Blueprint Consistency Review (`backend/render.staging.yaml`):**
  - **Consistent:** `rootDir: backend`, `buildCommand: npm install`, `startCommand: npm start`, `healthCheckPath: /ready`, `NODE_ENV=staging`, `numInstances: 2`, `ALLOW_DEV_OTP_LOG=false`, `SHOW_DEV_OTP=false`, `SEED_DEMO_DATA=false`.
  - **Gap 1 — Missing explicit region:** `region: singapore` is **not** declared in `backend/render.staging.yaml` (Render defaults to US Oregon if omitted). Add `region: singapore` before Phase 11.3 deployment if Singapore colocation is approved.
  - **Gap 2 — Dedicated background worker not separated:** Follow-up and monitoring schedulers currently run in-process inside the `web` service protected by MongoDB atomic `SchedulerLease`. A separate Render `worker` service is **not** currently wired or declared (optional architectural choice; adds cost if separated).
  - **Gap 3 — Secret naming:** Staging blueprint uses `ENCRYPTION_KEY` (consistent with `cryptoService.js`), while production `backend/render.yaml` uses `AES_SECRET_KEY`.
- **Services Created / Modified:** None.

---

## 5. MongoDB Atlas Authentication Results

- **Authentication Status:** `NOT_AUTHENTICATED`
- **Org / Project / DB Admin / Cluster / User / Network / Backup Permissions:** `PERMISSION_MISSING` (cannot query)
- **Observed Evidence:**
  - `mongosh` CLI: `NOT_INSTALLED`
  - `atlas` CLI: `NOT_INSTALLED`
  - `~/.config/atlascli`: `False`, `~/.mongodb`: `False`
  - `MONGODB_ATLAS_PUBLIC_KEY`: `UNSET`
  - `MONGODB_ATLAS_PRIVATE_KEY`: `UNSET`
  - `STAGING_MONGODB_URI`: `UNSET`
  - No Atlas plugin/MCP installed.
- **Architecture Review:** Local codebase supports separate dev/staging/prod DB URIs, fail-closed startup in `staging`/`production`, least-privilege DB credentials, TLS (`mongodb+srv://`), zero DB creds in frontend code, and synthetic-only seeding (`seedStagingHospitals.js`). Singapore region (`ap-southeast-1` on AWS via Atlas) must be selected explicitly when creating the staging cluster (availability varies by tier/cloud provider).
- **Clusters / Users Created:** None.

---

## 6. Permission Verification Summary

| Provider | Auth | Read Org/Workspace | Create/Manage Staging | Manage Env/Secrets | Multi-Instance / Tier Check |
|---|---|---|---|---|---|
| Vercel | `NOT_AUTHENTICATED` | `PERMISSION_MISSING` | `PERMISSION_MISSING` | `PERMISSION_MISSING` | `NOT_CONFIGURED` |
| Render | `NOT_AUTHENTICATED` | `PERMISSION_MISSING` | `PERMISSION_MISSING` | `PERMISSION_MISSING` | `NOT_CONFIGURED` |
| MongoDB Atlas | `NOT_AUTHENTICATED` | `PERMISSION_MISSING` | `PERMISSION_MISSING` | `PERMISSION_MISSING` | `NOT_CONFIGURED` |

*No MFA bypass, browser-storage probing, or unrelated file inspection was attempted.*

---

## 7. Infrastructure Configuration Review

- Existing staging configurations (`backend/render.staging.yaml`, `frontend/vercel.staging.json`, `backend/.env.staging.example`, `frontend/.env.staging.example`, `backend/scripts/seedStagingHospitals.js`) are present, non-destructive, and isolated from production.
- **Action needed before Phase 11.3 deployment (not applied in this read-only phase):**
  1. Pin `region: singapore` in `backend/render.staging.yaml` (and match Atlas region `ap-southeast-1`).
  2. Decide whether schedulers stay in-process on the 2 `web` instances (already fenced with `SchedulerLease` + `assertLeaseHeld()`) or split into a dedicated Render `worker` service.
  3. Standardise `ENCRYPTION_KEY` naming in legacy root `.env.example` / production docs later (do not alter production env blindly).
  4. Replace `REPLACE_WITH_STAGING_BACKEND_URL` in `frontend/vercel.staging.json` once the staging Render URL exists.

---

## 8. Secret-Management Audit

| Check | Result | Evidence |
|---|---|---|
| `.env` files tracked by Git | `PASS` | `git ls-files '*.env' 'backend/.env' 'frontend/.env'` → **`0` files** |
| `.env` files ignored by `.gitignore` | `PASS` | `.gitignore:13:*.env` matches `backend/.env` and `frontend/.env` |
| Secret patterns in Git-tracked files (`mongodb+srv://`, AWS, private keys, Render/Vercel/GitHub tokens, SendGrid, real Twilio SIDs) | `PASS` | **`0` matches** across all tracked files |
| DB URIs / JWT / OTP / Encryption / SMTP / Provider keys in `frontend/src` | `PASS` | **`0` matches** |
| DB URIs / JWT / OTP / Encryption / SMTP / Provider keys in `frontend/dist` | `PASS` | **`0` matches** |
| Secrets printed in logs/reports | `PASS` | Masked / boolean statuses only |

---

## 9. Cost and Billing Assessment (Estimates Only — Not Guaranteed Pricing)

*No paid plan was activated and no charges were authorised.*

| Component | Proposed Platform | Free-Tier Limits | Paid-Tier Requirement & Est. Monthly Recurring | Additional Usage / Scaling / Backup Costs |
|---|---|---|---|---|
| **Frontend** | Vercel | Hobby (\$0/mo): non-commercial, limited team seats | Pro ~\$20/mo/seat (commercial/team) | Bandwidth/build/function overages on high traffic |
| **Backend API (x2 instances)** | Render (`singapore`) | Free tier: 1 sleeping instance only (cannot test multi-instance) | Starter ~\$7/mo/instance or Standard ~\$25/mo/instance → **~\$14–\$50/mo** for 2 instances | Bandwidth overages; scales linearly per added instance |
| **Background Worker** *(optional)* | Render (`singapore`) | No free background workers | Starter ~\$7/mo+ *(only if split from in-process schedulers)* | \$0 extra if kept in-process with `SchedulerLease` |
| **Database** | MongoDB Atlas (`ap-southeast-1` SG) | M0 Free (\$0/mo): 512 MB, shared RAM, no SLA, no automated backups | M10 Dedicated ~\$57+/mo (automated backups, point-in-time recovery, VPC/peering) | Storage growth, backup snapshots, data transfer, read/write scaling |
| **Transactional Email** | Dedicated staging SMTP (Mailtrap / Brevo / SendGrid) | Free tiers (~100–300 emails/day, sandbox limits) | Paid tiers ~\$10–\$20+/mo once real volume scales | Per-email overage, dedicated IP if needed |
| **File Storage** | Secure object storage (R2 / S3 / Blob — **not yet implemented**) | Limited free tiers (e.g. R2 ~10 GB) | Pay-as-you-go ~\$0.015–\$0.025/GB-mo + egress (if S3) | Request/egress fees; encrypted bucket + signed URLs required for PHI |
| **Domain** | MediFORM-owned domain (`mediform.health` referenced in code) | N/A | Annual registrar renewal (~varies by TLD, e.g. `.health` higher than `.com`) | DNS/SSL typically free via Cloudflare/Vercel |

**Minimum staging validation estimate (non-production, synthetic data):**
- **Low-cost path (Atlas M0 + Vercel Hobby + Render Starter x2 + free SMTP sandbox):** ~**\$14/mo** *(no automated DB backups)*.
- **Full backup/restore drill path (Atlas M10 + Render Standard x2 + team Vercel Pro):** ~**\$127+/mo**.

---

## 10. Infrastructure Readiness Matrix

| Gate | Required Evidence | Result | Reason / Detail |
|---|---|---|---|
| **G1** | Vercel authentication and project permissions | **`BLOCKED`** | `NOT_AUTHENTICATED`; CLI missing; MCP `Unauthorized` |
| **G2** | Render authentication and service permissions | **`BLOCKED`** | `NOT_AUTHENTICATED`; CLI/plugin missing |
| **G3** | MongoDB Atlas authentication and project permissions | **`BLOCKED`** | `NOT_AUTHENTICATED`; `atlas`/`mongosh` CLIs/plugin missing |
| **G4** | Staging infrastructure configuration verified | **`PASS`** *(local templates)* | Blueprints, env examples, health endpoints, and seeder verified on disk *(note: `region: singapore` not yet pinned in `render.staging.yaml`)* |
| **G5** | Secret-management readiness | **`PASS`** *(local repo hygiene)* | `0` tracked `.env`, `0` secret matches in repo/frontend/dist; live provider secret managers `NOT_CONFIGURED` |
| **G6** | Infrastructure cost and billing approval | **`BLOCKED`** | No explicit founder approval for paid Render x2 / Atlas tier / commercial Vercel |
| **G7** | Domain and deployment ownership readiness | **`BLOCKED`** | `mediform.health` referenced as default URL, but domain ownership/DNS control unverified |
| **G8** | Staging architecture approval | **`BLOCKED`** | Pending founder sign-off on Singapore region, in-process vs separate worker, and object storage deferral |

---

## 11. Missing Requirements

1. Active authenticated sessions/permissions for **Vercel**, **Render**, and **MongoDB Atlas**.
2. Dedicated staging SMTP sandbox account/credentials (placed directly in Render secret manager, never chat/Git).
3. Explicit cost/plan authorisation for Render multi-instance and Atlas tier.
4. Verification of `mediform.health` domain ownership (or decision to use provider-assigned staging preview URL only).
5. Architectural sign-off on: (a) `region: singapore` pinning, (b) keeping schedulers in-process with `SchedulerLease` vs separate Render `worker`, and (c) deferring object storage integration past initial staging.

---

## 12. Manual Actions Required from the Founder

*Do NOT paste passwords, API keys, access tokens, or private credentials into chat or repository files.*

1. **Vercel:** Authenticate via Antigravity Plugins Manager (or install `vercel` CLI locally and run `vercel login`). Confirm team/project ownership of existing production frontend and ability to create a separate `mediform-staging` project.
2. **Render:** Sign into Render Dashboard (verify workspace/billing status for paid Starter/Standard × 2 in **Singapore** region) and confirm whether Blueprint sync from GitHub is preferred.
3. **MongoDB Atlas:** Sign into Atlas, create a separate `mediform-staging` project (never inside the production database), verify **Singapore (`ap-southeast-1`)** availability and tier choice (M0 vs M10+).
4. **Domain / DNS:** Confirm whether you own and control DNS for `mediform.health` (or confirm staging will use `*.vercel.app` / `*.onrender.com` URLs).
5. **Email Sandbox:** Create a free Mailtrap / Brevo / SendGrid sandbox account for staging only.
6. **Written Approvals:** Confirm in writing: (a) approved monthly budget/tiers, (b) Singapore region, (c) in-process scheduler vs dedicated worker, and (d) approval to proceed to Phase 11.3.

---

## 13. Risks and Blockers

- **Unverified existing cloud resources:** Cannot confirm whether staging service/project names conflict with existing resources on Vercel, Render, or Atlas.
- **US-default latency risk:** Without explicit `region: singapore`, `backend/render.staging.yaml` deploys to Oregon (US) by default.
- **No automated backup on M0:** Atlas M0 Free does not support managed point-in-time recovery or automated backup drills.
- **No external object storage:** Large JSON document uploads (`10mb` limit) increase backend memory pressure and database bloat; dedicated encrypted object storage is recommended before pilot scale.
- **Production rewrite hazard:** Existing `vercel.json`, `frontend/vercel.json`, and `frontend/netlify.toml` rewrite `/api/*` directly to production — any preview deployment created under the production Vercel project risks hitting production data.

---

## 14. Phase 11.3 Entry Recommendation

**Hold Phase 11.3 entry** until Gates **G1, G2, G3, G6, G7, and G8** are resolved by the founder. Once provider authentication and written infrastructure/cost authorisation are confirmed, update `backend/render.staging.yaml` with `region: singapore` and proceed immediately into Phase 11.3 (Infrastructure Foundation).

---

## 15. Final Verdict

### **`BLOCKED — PROVIDER AUTHENTICATION INCOMPLETE.`**
