# PHASE 11.3 — INFRASTRUCTURE GAP REGISTER

**Date:** 30 December 2026

| Gap ID | Severity | Component | Observed Gap / Evidence | Remediation | Target Phase |
|---|---|---|---|---|---|
| **GAP-01** | **P0** | Backend hosting | `https://mediform-backend.onrender.com` returns `404 X-Render-Routing: no-server` (both direct & via Vercel proxy) | Confirm service status in Render; deploy isolated staging & production backends | 11.4 / Provisioning |
| **GAP-02** | **P0** | Live frontend drift | `mediform-frontend-ochre.vercel.app` serves outdated bundle (`NETWORK_UNAVAILABLE=0`, `MEDIFORM STAGING=0`) | Deploy verified Phases 10–11.2B build via existing Vercel project | 11.4 |
| **GAP-03** | **P0** | Cloud DB unverified | Local `.env` uses placeholder URI; Atlas unauthenticated; zero live backup/restore evidence | Provision Atlas `mediform_staging` (`ap-southeast-1`) & test restore | 11.4 |
| **GAP-04** | **P1** | Provider auth | Vercel MCP `Unauthorized`; `vercel`/`render`/`atlas`/`mongosh`/`gh` CLIs absent | Founder completes official provider sign-ins | Pre-11.4 |
| **GAP-05** | **P1** | Frontend headers | Live HTML missing `CSP`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy` | Add `headers` block in `vercel.json` / `frontend/vercel.json` | 11.4 |
| **GAP-06** | **P1** | Staging isolation | No live staging environment; root/frontend `vercel.json` hardcode prod backend URL | Configure separate staging env vars / preview rewrite | 11.4 |
| **GAP-07** | **P1** | Render region | `backend/render.staging.yaml` omits `region: singapore` (defaults to US Oregon) | Pin `region: singapore` | 11.4 |
| **GAP-08** | **P1** | Document storage | Zero S3/R2/Cloudinary/Blob; uploads rely on 10 MB JSON bodies | Implement encrypted object storage + signed URLs before pilot | Pre-Pilot |
| **GAP-09** | **P1** | Email verification | Staging SMTP sandbox not provisioned; live inbox receipt untested | Provision Mailtrap/Brevo sandbox & test receipt | 11.4 |
| **GAP-10** | **P1** | Monitoring / APM | No error tracking, uptime pings, or alert routing beyond console logs & `/ready` | Add uptime monitor on `/ready` + error tracker (e.g. Sentry) | Pre-Pilot |
| **GAP-11** | **P2** | CI/CD pipeline | `.github/` directory absent — no automated tests/build/secret scan on PR | Add `.github/workflows/ci.yml` | 11.4 |
| **GAP-12** | **P2** | DB indexes | `Transfer.js` lacks `fh`/`th` indexes; `Referral.js` lacks `referringHospital` index | Add targeted compound indexes with query-plan review | 11.4 |
| **GAP-13** | **P2** | Domain ownership | `mediform.health` resolves (`64.29.17.65`, `64.29.17.1`), ownership unverified | Verify registrar/DNS ownership or use provider URLs | Pre-Prod |
| **GAP-14** | **P2** | Env naming drift | Legacy `.env.example` / `backend/render.yaml` use `AES_SECRET_KEY`; staging uses `ENCRYPTION_KEY` | Standardise docs & env templates carefully | 11.4 |
| **GAP-15** | **P3** | Carrier SMS | No Twilio/carrier SDK (`SMS_NOT_CONFIGURED` reported truthfully) | Keep deferred unless clinical ops requires carrier SMS | Post-Pilot |
