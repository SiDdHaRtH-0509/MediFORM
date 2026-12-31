# PHASE 11.2C.1A — FOUNDER PROVIDER AUTHENTICATION & APPROVAL REPORT

**Project:** MediFORM — Secure Hospital-to-Hospital Patient Referral, Clinical Handoff and Care Coordination Platform  
**Date:** 30 December 2026  
**Previous Phase:** Phase 11.2C.1 (`BLOCKED — PROVIDER AUTHENTICATION INCOMPLETE.`)  
**Execution Mode:** Authentication re-verification, pricing & architecture review, and founder approval register  
**Git / Provisioning / Spending Policy:** NO staging (`0` staged files), NO commits, NO pushes, NO PRs, NO cloud provisioning, NO DNS changes, NO billing activation, **\$0 spent**

---

## 1. Executive Summary

A fresh authentication check confirmed that **no provider account (Vercel, Render, or MongoDB Atlas) has become authenticated** since Phase 11.2C.1. Additionally, no explicit founder sign-off has been recorded yet for domain ownership, email sandbox creation, Singapore region pinning, scheduler architecture, object-storage deferral, monthly spending cap, or Phase 11.3 authorisation.

This report clearly separates four distinct conditions:

| Condition | Current State |
|---|---|
| **Authenticated** | **NO** — Vercel, Render, and MongoDB Atlas are all `NOT_AUTHENTICATED` |
| **Permission verified** | **NO** — Org/workspace/project permissions could not be queried |
| **Founder approved** | **PENDING** — Written founder decisions required for all register items |
| **Provisioning authorised** | **NO** — Phase 11.3 remains held |

**Final Verdict:** **`BLOCKED — PROVIDER AUTHENTICATION INCOMPLETE.`**

---

## 2. Repository Baseline (Re-Verified)

- **Branch / Commit:** `main` @ `63725af` (`origin`: `https://github.com/SiDdHaRtH-0509/MediFORM.git`)
- **Working Tree:** `102` status entries (`32` modified tracked files, **`0` staged files**) — all prior code, reports, and demo assets preserved intact.
- **Prior Reports Reviewed:** `MEDIFORM_PHASE_11_2C_FINAL_REPORT.md` and `PHASE_11_2C_1_PROVIDER_AUTHENTICATION_AND_INFRASTRUCTURE_AUTHORISATION_REPORT.md`.
- **Staging Configurations Present:** `backend/render.staging.yaml`, `frontend/vercel.staging.json`, `backend/.env.staging.example`, `frontend/.env.staging.example`, `backend/scripts/seedStagingHospitals.js`.
- **Key Config Note:** `backend/render.staging.yaml` does not yet explicitly pin `region: singapore` (deferred to Phase 11.3 once approved — no files modified in this phase).

---

## 3. Vercel Authentication Evidence

- **Result:** **`BLOCKED`** (`NOT_AUTHENTICATED`)
- **Re-verified evidence (30 Dec 2026):**
  - `vercel` CLI: `NOT_INSTALLED`
  - `~/.vercel`: `False`; `%APPDATA%\com.vercel.cli`: `False`
  - `VERCEL_TOKEN`: `UNSET`
  - Vercel MCP (`get_auth_user`): `Unauthorized: rejected by transport`
  - `list_plugin_accounts`: `"No installed plugins declare account sign-ins."`
- **Unverified checks (require live auth):** Account/team identity, team permissions, existing production project access, GitHub linkage, project creation (`mediform-staging`), env-var management, preview deploys, custom-domain management.
- **Manual step required:** Authenticate via Antigravity Plugins Manager or install the official Vercel CLI (`npm i -g vercel`) and run `vercel login` (complete MFA directly in browser; do **not** paste tokens into chat).
- **Deployments performed:** None.

---

## 4. Render Authentication Evidence

- **Result:** **`BLOCKED`** (`NOT_AUTHENTICATED`)
- **Re-verified evidence (30 Dec 2026):**
  - `render` CLI: `NOT_INSTALLED`
  - `~/.render`: `False`
  - `RENDER_API_KEY`: `UNSET`
  - No Render plugin/MCP installed.
- **Blueprint Readiness (`backend/render.staging.yaml`):**
  - Supports `numInstances: 2`, `healthCheckPath: /ready`, `NODE_ENV=staging`, separate staging service (`mediform-backend-staging`), and isolated env vars.
  - **Required update in Phase 11.3:** Add `region: singapore` (Render supports Singapore with no regional surcharge; omitted region defaults to US Oregon).
- **Unverified checks:** Workspace ownership/permissions, billing visibility, blueprint sync, live multi-instance quota, dedicated worker permissions.
- **Manual step required:** Sign into the official Render Dashboard to verify workspace ownership, billing readiness, and Singapore region access. Do **not** share API keys in chat.
- **Services created / modified:** None.

---

## 5. MongoDB Atlas Authentication Evidence

- **Result:** **`BLOCKED`** (`NOT_AUTHENTICATED`)
- **Re-verified evidence (30 Dec 2026):**
  - `mongosh` CLI: `NOT_INSTALLED`; `atlas` CLI: `NOT_INSTALLED`
  - `~/.config/atlascli`: `False`; `~/.mongodb`: `False`
  - `MONGODB_ATLAS_PUBLIC_KEY` / `MONGODB_ATLAS_PRIVATE_KEY` / `STAGING_MONGODB_URI`: all `UNSET`
  - No Atlas plugin/MCP installed.
- **Target Architecture:** Separate staging project `mediform-staging`, AWS **Singapore (`ap-southeast-1`)**, least-privilege DB user, TLS enabled, restricted IP access list, synthetic data only.
- **Unverified checks:** Org/project permissions, cluster creation rights, DB user & network-access admin rights, backup settings, exact tier availability in `ap-southeast-1`.
- **Manual step required:** Sign into MongoDB Atlas console, verify org permissions, create (only when Phase 11.3 is approved) a separate `mediform-staging` project, and check live `ap-southeast-1` pricing in the Atlas Pricing Calculator.
- **Clusters / DBs created:** None.

---

## 6. Domain Ownership Verification

- **Result:** **`PENDING`** (`NOT VERIFIED`)
- **Codebase reference:** `mediform.health` appears as default `APP_PUBLIC_URL` fallback across `qrController.js`, `referralController.js`, `QRGeneratorModal.jsx`, `api.js`, and `qrShareUtils.js` (prior demo ran on `mediform-frontend-ochre.vercel.app`).
- **Ownership proof:** None in repository (no DNS/registrar records).
- **Policy:** Staging must use **provider-assigned URLs** (`*.vercel.app` and `*.onrender.com`) until founder proves domain ownership and DNS control. Production DNS untouched; no domain purchased.

---

## 7. Email Sandbox Readiness (Public Limits & Pricing — Dec 2026)

| Provider | Free Tier / Sandbox | Rate & Retention Limits | Paid Entry Tier | Suitability for Staging |
|---|---|---|---|---|
| **Mailtrap** | **Dedicated Email Sandbox:** 50 test emails/mo (1 sandbox, 1 seat); **Live Sending:** 4,000/mo (150/day) | Sandbox: 10 emails/view, 1 email/10s; Live: 3-day log retention | Sandbox Basic: **\$17/mo** (\$14/mo annual, 500 tests/mo); Sending: ~**\$15/mo** | **Recommended for staging** (dedicated trap sandbox prevents accidental sends to real inboxes; no sender domain required for sandbox) |
| **Brevo** | Permanent free: **300 emails/day** (~9,000/mo max), 100k contacts | Forced Brevo footer branding; 1 user seat; no standalone trap sandbox | Starter: **\$9/mo** (5,000/mo, removes daily cap) | Good low-cost alternative for **controlled test inbox** testing (requires sender verification) |
| **SendGrid** | **No permanent free tier** *(discontinued)*; 60-day trial (100/day) only | Stops sending after 60-day trial unless upgraded | Essentials: **\$19.95/mo** (50,000/mo; ~\$0.0013/extra email) | Not recommended for indefinite free staging |

- **Status:** **`PENDING`** — Founder must create the chosen staging account directly via the provider's official site and place credentials strictly inside Render's staging secret manager (never chat, Git, or reports). Zero emails or OTPs sent during this phase.

---

## 8. Infrastructure Architecture Decisions (Proposed — Awaiting Founder Approval)

| Decision | Recommended Configuration | Rationale | Founder Status |
|---|---|---|---|
| **A. Region** | **Singapore** (Render `singapore` + Atlas AWS `ap-southeast-1`) | Low APAC/India latency; zero Render regional surcharge; colocated app + DB reduces RTT | `PENDING` |
| **B. Scheduler** | Retain **in-process scheduler** with MongoDB `SchedulerLease` + `assertLeaseHeld()` | Already hardened & locally verified (`0` dupes, mutation fencing, crash failover); saves dedicated worker cost (~\$7+/mo) | `PENDING` |
| **C. Object Storage** | **Defer** for initial synthetic staging; **mandatory** before controlled hospital pilot | Keeps Phase 11.3 focused; must adopt encrypted bucket + access control + expiring signed URLs before real documents/PHI | `PENDING` |
| **D. Staging Isolation** | Separate Vercel project, Render service (`numInstances: 2`), Atlas project/DB, secrets, and SMTP sandbox; zero prod API routing or real PHI | Prevents cross-environment contamination and production risk | `PENDING` |

---

## 9. Budget Assessment (Public Estimates — Not Guaranteed Final Bills)

*Current public provider pricing gathered 30 Dec 2026. Final bills vary by region, taxes, currency conversion, and actual usage.*

| Line Item | Scenario 1: Minimum Synthetic Staging | Scenario 2: Recommended Staging (w/ Backups) | Scenario 3: Initial Commercial Production |
|---|---|---|---|
| **Vercel (Frontend)** | Hobby: **\$0/mo** *(non-commercial only; 100 GB BW)* | Hobby: **\$0/mo** *(or Pro \$20/mo/seat if team/commercial)* | Pro: **\$20/mo/seat** *(includes \$20 usage credit)* |
| **Render (Backend API, x2)** | Hobby workspace (\$0) + 2× Starter (\$7): **\$14/mo** *(0.5c/512 MB, 5 GB BW)* | Hobby (\$0) or Pro (\$25) + 2× Starter (\$7) = **\$14–\$39/mo** | Pro workspace (\$25) + 2× Standard (\$25): **\$75/mo** *(1c/2 GB, 25 GB BW, autoscaling)* |
| **MongoDB Atlas (AWS `ap-southeast-1`)** | M0 Free: **\$0/mo** *(512 MB, ~100 ops/s, pauses after 30d idle, **no backups**)* | Atlas Flex: **\$8–\$30/mo** *(hard-capped, up to 5 GB, **1 daily snapshot**, no PITR)* | M10 Dedicated: **~\$57–\$66/mo** *(2 GB RAM, 2 vCPU, 10 GB NVMe; APAC ~5–15% variance)* |
| **Backups** | \$0 *(manual `mongodump` only)* | Included (1 daily snapshot on Flex) | **~\$0.14–\$0.20/GB-mo** snapshot storage (+ PITR growth) |
| **Email** | Mailtrap Sandbox Free: **\$0/mo** *(50/mo)* or Brevo Free (**\$0/mo**, 300/day) | Mailtrap/Brevo Free: **\$0/mo** *(or Brevo Starter \$9/mo)* | Mailtrap Sending **~\$15/mo** or Brevo Starter **\$9/mo+** / SendGrid **\$19.95/mo** |
| **File / Object Storage** | Deferred: **\$0/mo** | Deferred: **\$0/mo** | R2/S3 pay-as-you-go: **~\$1–\$5/mo** early volume |
| **Domain** | Provider URLs (`*.vercel.app` / `*.onrender.com`): **\$0/mo** | Provider URLs: **\$0/mo** | `mediform.health` annual renewal *(registrar-dependent; amortised ~\$5–\$10+/mo)* |
| **Monitoring / Logs** | Built-in Render/Vercel logs: **\$0/mo** | Built-in logs (1h Vercel Hobby): **\$0/mo** | Pro log retention + optional APM (**\$0–\$29+/mo**) |
| **Additional Usage** | Render BW overage **\$0.15/GB** beyond 5 GB | Render BW **\$0.15/GB**; Atlas Flex hard-capped at \$30 | Render BW **\$0.15/GB**; Atlas egress & extra storage **~\$0.10/GB-mo**; Vercel overages |
| **Estimated Monthly Total** | **~\$14/mo** *(+ usage)* | **~\$22–\$89/mo** *(+ usage)* | **~\$185–\$245+/mo** *(+ tax/usage/growth)* |

---

## 10. Founder Approval Register

*No approval is inferred from silence. Every item remains `PENDING` until explicitly recorded with date and evidence.*

| Approval Item | Authenticated | Permission Verified | Founder Approved | Provisioning Authorised | Status | Date / Evidence |
|---|---|---|---|---|---|---|
| Vercel authentication (`mediform-staging`) | No | No | No | No | **`PENDING`** | Re-verified `NOT_AUTHENTICATED` (30 Dec 2026) |
| Render authentication (`mediform-backend-staging`) | No | No | No | No | **`PENDING`** | Re-verified `NOT_AUTHENTICATED` (30 Dec 2026) |
| MongoDB Atlas authentication (`mediform-staging`) | No | No | No | No | **`PENDING`** | Re-verified `NOT_AUTHENTICATED` (30 Dec 2026) |
| Domain ownership (`mediform.health`) | N/A | No | No | No | **`PENDING`** | Code refs only; no DNS proof |
| Email sandbox (Mailtrap / Brevo) | No | No | No | No | **`PENDING`** | Provider comparison complete |
| Singapore region (`singapore` / `ap-southeast-1`) | N/A | N/A | No | No | **`PENDING`** | Awaiting explicit founder reply |
| Scheduler architecture (in-process `SchedulerLease`) | N/A | N/A | No | No | **`PENDING`** | Awaiting explicit founder reply |
| Object storage deferral (staging only) | N/A | N/A | No | No | **`PENDING`** | Awaiting explicit founder reply |
| Monthly budget scenario (1 / 2 / 3) | N/A | N/A | No | No | **`PENDING`** | Pricing estimates presented above |
| Phase 11.3 authorisation | N/A | N/A | No | No | **`PENDING`** | Blocked on all items above |

---

## 11. Security Findings

- Zero credentials requested, collected, inspected from browser stores, or exposed in reports.
- MFA and account security untouched.
- Production services, configs, databases, and DNS remain completely untouched.
- Local secret hygiene confirmed in Phase 11.2C.1 (`0` tracked `.env` files, `0` leaked secret patterns).

---

## 12. Remaining Blockers

1. **Vercel** authentication & project-creation permission verification.
2. **Render** authentication, workspace/billing readiness, and Singapore region check.
3. **MongoDB Atlas** authentication, org/project rights, and `ap-southeast-1` tier check.
4. **Domain ownership** confirmation (or explicit approval to use `*.vercel.app` / `*.onrender.com` for staging).
5. **Email sandbox** account creation (Mailtrap / Brevo) by founder.
6. **Written founder approvals** for region, scheduler, object-storage deferral, monthly budget scenario, and Phase 11.3 entry.

---

## 13. Phase 11.3 Entry Recommendation

**Do NOT enter Phase 11.3 yet.** To unblock Phase 11.3:
1. Complete official sign-ins for **Vercel**, **Render**, and **MongoDB Atlas** (and create a free **Mailtrap** or **Brevo** staging sandbox).
2. Reply with explicit written sign-off covering: (a) domain status, (b) Singapore region, (c) keeping in-process `SchedulerLease`, (d) object-storage deferral for synthetic staging, (e) approved monthly budget scenario (Scenario 1 ~\$14/mo or Scenario 2 ~\$22–\$89/mo), and (f) authorisation to begin Phase 11.3.

---

## Final Verdict

### **`BLOCKED — PROVIDER AUTHENTICATION INCOMPLETE.`**
