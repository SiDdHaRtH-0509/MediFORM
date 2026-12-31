# MediFORM — Phase 11.1 Baseline Audit (Stage Zero)

**Date:** 2026-12-30 | **Branch:** `main` @ `63725af` | **Git Policy:** No commit, no push, no merge.

## 1. Repository State
- `29` modified tracked files (Phase 10, 10.1, 11 local hardening).
- `0` staged files (`git diff --cached --name-only` empty).
- Ignored files present: `backend/.env`, `backend/node_modules/`, `frontend/.expo/`, `frontend/dist/`, `frontend/node_modules/`.
- Untracked demo media files preserved verbatim (`.pptx`, `.mp4`, `.srt`, `.txt`).

## 2. Actual Deployment Topology & STOP Check
- **Frontend Config:** `vercel.json` / `frontend/vercel.json` / `frontend/netlify.toml` proxy `/api/*` → `https://mediform-backend.onrender.com/api/*` (live **production** URL — NOT touched).
- **Backend Blueprint:** `backend/render.yaml` defines 1 web service (`mediform-backend`, `NODE_ENV=production`, `PORT=10000`, `MONGODB_URI`, `JWT_SECRET`, `OTP_SERVER_SECRET`, `AES_SECRET_KEY`, `CORS_ORIGIN`). **No staging service, no `healthCheckPath`, no `numInstances: 2`, and no `SMTP_*` env vars declared.**
- **Local `backend/.env` (names only — zero values printed):** `MONGODB_URI` is a placeholder (`placeholder=True`), `JWT_SECRET` is a placeholder (`placeholder=True`), `OTP_SERVER_SECRET`/`CORS_ORIGIN`/`NODE_ENV`/`TWILIO_ACCOUNT_SID` are missing, `ENCRYPTION_KEY` is 64 chars, `SMTP_*` is set (NOT contacted to avoid touching real inboxes).
- **Available CLIs:** Only `docker.exe` (`vercel`, `render`, `railway`, `fly`, `netlify`, `mongosh` unavailable).
- **STOP Condition Triggered for Cloud Actions:** Because no isolated cloud staging environment is provisioned or distinguishable from production (`mediform-backend.onrender.com`), **zero cloud deployments, cloud load tests, or external email/SMS dispatches were executed.** All runtime verification ran strictly against local ephemeral infrastructure.

## 3. Code-Level Risk Highlights Identified in Stage Zero
1. `backend/services/otpService.js:100` logs raw 6-digit OTP codes to stdout whenever `NODE_ENV !== 'test'` (including `production`!) if SMTP fails.
2. `backend/controllers/transferController.js:1249` reports `gatewayMode: 'CARRIER_GATEWAY'` whenever `TWILIO_ACCOUNT_SID` is set, yet **no `twilio` package or SMS SDK call exists** in `backend/`.
3. `backend/services/schedulerLeaseService.js` lacks `renewLease()` for long-running ticks and resets `leaseUntil: now` inside `releaseLease()`, allowing offset instances to execute again inside the same interval window.
4. `backend/render.yaml` lacks staging topology and healthcheck path.
