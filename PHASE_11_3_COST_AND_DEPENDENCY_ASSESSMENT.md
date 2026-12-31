# PHASE 11.3 — COST AND DEPENDENCY ASSESSMENT

**Date:** 30 December 2026  
**Note:** Estimates use public provider pricing gathered 30 Dec 2026 and are **not guaranteed final bills**. Zero paid services were activated.

---

## 1. Monthly Cost Breakdown

| Component | Free Tier | Paid Minimum | Staging Estimate | Initial Prod Estimate | Usage-Dependent / Optional Costs |
|---|---|---|---|---|---|
| **Vercel (Frontend — existing project)** | Hobby: **\$0/mo** *(non-commercial, 100 GB BW, 1h logs)* | Pro: **\$20/mo/seat** *(includes \$20 credit)* | **\$0/mo** *(Hobby)* | **\$20/mo/seat** *(Pro)* | Overages ~\$0.15/GB BW after pool |
| **Render (Backend API — `singapore`)** | Free: 1 sleeping instance *(no multi-instance)* | Starter: **\$7/mo/instance**; Standard: **\$25/mo/instance** | **\$14/mo** *(2× Starter, Hobby ws)* | **\$75/mo** *(Pro ws \$25 + 2× Standard)* | BW overage **\$0.15/GB** (5 GB Hobby / 25 GB Pro) |
| **MongoDB Atlas (`ap-southeast-1`)** | M0: **\$0/mo** *(512 MB, no auto backups)* | Flex: **\$8–\$30/mo** *(1 daily snapshot)*; M10: **~\$57–\$66/mo** | **\$0–\$30/mo** *(M0 or Flex)* | **~\$57–\$66/mo** *(M10 + APAC variance)* | Snapshots ~\$0.14–\$0.20/GB-mo; extra storage ~\$0.10/GB-mo; egress |
| **Email (SMTP)** | Mailtrap Sandbox: **\$0** (50/mo); Brevo: **\$0** (300/day) | Brevo Starter **\$9/mo**; Mailtrap Sending **~\$15/mo** | **\$0/mo** | **\$9–\$20/mo** | SendGrid has no free tier (60d trial only; \$19.95/mo min) |
| **SMS** | N/A *(not implemented)* | Optional carrier API later | **\$0/mo** | **\$0/mo** *(deferred)* | Per-SMS carrier rates if implemented |
| **Object Storage (R2/S3)** | R2 free allowance (~10 GB) | Pay-as-you-go | **\$0/mo** *(deferred)* | **~\$1–\$5/mo** | Storage + requests + egress (S3) |
| **Monitoring / Uptime** | Free uptime checkers / Sentry dev tier | Paid tiers ~\$26–\$29+/mo | **\$0/mo** | **\$0–\$29/mo** | Log retention & event volume |
| **Domain & DNS** | Provider URLs (`*.vercel.app`, `*.onrender.com`) | Annual registrar renewal | **\$0/mo** | **~\$5–\$10+/mo** *(amortised)* | `.health` TLD typically costs more than `.com` |
| **Total Estimated Monthly** | — | — | **~\$14–\$44/mo** | **~\$171–\$235+/mo** | Plus taxes & traffic growth |

---

## 2. Critical Dependency Chain

```text
Provider Auth (Vercel + Render + Atlas)
   └─> Approved Staging Git Branch + CI Checks
          ├─> Render Staging Backend (Singapore, 2x Starter, /ready) <── Atlas Staging DB (ap-southeast-1) + SMTP Sandbox
          └─> Existing Vercel Project (Updated Build + Security Headers + Staging Env)
                 └─> Live Cloud Validation (Auth, Isolation, Consent, 2-Instance Scheduler Failover)
                        └─> Pre-Pilot Hardening (Object Storage + Monitoring + Clinical Governance Sign-off)
                               └─> Production Release
```
