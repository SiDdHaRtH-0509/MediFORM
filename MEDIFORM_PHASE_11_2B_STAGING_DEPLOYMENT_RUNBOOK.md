# MEDIFORM — PHASE 11.2B STAGING DEPLOYMENT & ROLLBACK RUNBOOK

**Date:** 30 December 2026  
**Status:** Ready for execution once user approves resources, billing, and credentials. **Do NOT run against production.**

---

## 1. Required Accounts & Approvals

- [ ] **MongoDB Atlas** account (new staging cluster `mediform_staging`; M0 free or M10+ paid if automated backups/restore drill required).
- [ ] **Render** account (explicit approval for paid Starter/Standard x2 plan for `numInstances: 2`, ~\$14–\$50/mo).
- [ ] **Vercel** account (separate project `mediform-staging`; never reuse production project rewrites).
- [ ] **Staging SMTP sandbox** account (e.g., Mailtrap / Brevo / SendGrid sandbox).
- [ ] Explicit approval to push/deploy a dedicated staging branch or upload staging config.

## 2. Generate Unique Staging Secrets (Run Locally — Never Commit)

```powershell
# Generate 3 DISTINCT 64-hex secrets for JWT_SECRET, OTP_SERVER_SECRET, ENCRYPTION_KEY
node -e "console.log('JWT_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log('OTP_SERVER_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log('ENCRYPTION_KEY=' + require('crypto').randomBytes(32).toString('hex'))"
```

Store strictly in Render's staging secret manager. Never paste into Git, frontend env, or documentation.

## 3. Database Initialization (MongoDB Atlas Staging)

1. Create a **separate** Atlas project/cluster named `mediform-staging` (do **not** reuse production cluster).
2. Create a dedicated DB user scoped strictly to `mediform_staging`.
3. Configure IP access rules restricting access to Render outbound IPs (avoid permanent `0.0.0.0/0` in long-lived staging).
4. Copy connection string into Render `MONGODB_URI` (format in `backend/.env.staging.example`).

## 4. Backend Deployment (Render Staging — 2 Instances)

1. Create a new Web Service from `backend/render.staging.yaml` (named `mediform-backend-staging`).
2. Confirm `NODE_ENV=staging`, `numInstances=2`, `healthCheckPath=/ready`, `ALLOW_DEV_OTP_LOG=false`, `SHOW_DEV_OTP=false`, `SEED_DEMO_DATA=false`.
3. Fill `MONGODB_URI`, `CORS_ORIGIN` (exact staging Vercel URL), `APP_PUBLIC_URL`, and `SMTP_*` sandbox credentials.
4. Deploy and confirm both Instance A and Instance B report healthy on:
   - `GET https://<STAGING_BACKEND>/health` → `200 ALIVE`
   - `GET https://<STAGING_BACKEND>/ready` → `200`, `ready: true`, `databaseReady: true`

## 5. Frontend Deployment (Vercel Staging)

1. Create a **separate** Vercel project (`mediform-staging`).
2. Replace placeholder backend URL in `frontend/vercel.staging.json` with your exact staging Render URL.
3. Configure **public** env vars from `frontend/.env.staging.example`:
   - `EXPO_PUBLIC_APP_ENV=staging`
   - `EXPO_PUBLIC_API_URL=https://<STAGING_BACKEND>/api`
   - `EXPO_PUBLIC_ALLOW_OFFLINE_DEMO=false`
4. Deploy and confirm the amber **`MEDIFORM STAGING — SYNTHETIC DATA ONLY`** banner appears at top of the UI.
5. Verify DevTools Network tab sends API requests ONLY to the staging backend (never `mediform-backend.onrender.com`).

## 6. Seed Synthetic 3-Hospital Data (Staging Only)

```powershell
$env:NODE_ENV="staging"
$env:MONGODB_URI="<YOUR_STAGING_ATLAS_URI>"
$env:STAGING_SEED_PASSWORD="<STRONG_12+_CHAR_SYNTHETIC_PASSWORD>"
cd C:\Users\clsid\MediForm\backend
node scripts/seedStagingHospitals.js
```

## 7. Cloud Verification Checklist

1. **Multi-instance scheduler:** Check Render logs for Instance A & B; verify only 1 holds `SchedulerLease` per cycle, `renewLease()` extends TTL, killing Instance A triggers automatic failover on Instance B with `0` duplicate jobs.
2. **SMTP sandbox:** Trigger synthetic `forgot-password` / registration OTP to controlled test inbox; confirm receipt in sandbox and zero OTPs in Render logs.
3. **CORS & Auth:** Send request from unauthorized origin (confirm blocked); verify staging JWT rejected by production and vice versa.
4. **3-Hospital isolation & consent:** Run cross-hospital probes against staging URL using synthetic accounts only.
5. **Backup & restore drill (Atlas M2/M10+ or manual dump):** Restore snapshot to a throwaway DB (`mediform_staging_restore_test`) and verify record counts.

## 8. Rollback & Shutdown Procedure

- **Backend rollback:** Render dashboard → `mediform-backend-staging` → Events → Roll back to previous healthy deploy (never touch `mediform-backend`).
- **Frontend rollback:** Vercel dashboard → `mediform-staging` → Deployments → Promote previous known-good deployment.
- **Staging shutdown (to stop costs):** Render → Suspend `mediform-backend-staging` (scale to 0 / suspend); Atlas → Pause cluster; revoke staging SMTP API key; delete synthetic restore DB.
