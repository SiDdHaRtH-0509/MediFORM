# MediFORM — Phase 11.1 Operational Runbook (Staging)

**Note:** Verified against repository code (`backend/index.js`, `backend/app.js`, `backend/render.yaml`, `vercel.json`). Cloud host rollback has **NOT** been executed in this session (**`NOT TESTED`**).

- **Build & Start:**
  - Frontend: `cd frontend && npm install && npm run build:web` → `frontend/dist`
  - Backend: `cd backend && npm install && npm start` (`node index.js`)
- **Health Check:** `GET /api/health` (zero PHI; `200 OK` / `200 DEGRADED_SCHEDULER` / `503 DEGRADED_DB`). Add `healthCheckPath: /api/health` to `backend/render.yaml` before deploying.
- **Startup Gate:** `assertProductionEnvironment()` exits `1` on missing/default/weak `JWT_SECRET`, `ENCRYPTION_KEY`/`AES_SECRET_KEY`, `OTP_SERVER_SECRET`, or invalid/wildcard `CORS_ORIGIN`.
- **Observability Checks:** Monitor HTTP `5xx`/`403` spikes, `GET /api/health` `schedulers.followUp.status` & `schedulers.monitoring.status`, `SchedulerLease` heartbeat timestamps, and SMTP failure logs (**fix `P11.1-SEC-01` before enabling prod SMTP logs!**).
- **Backup/Recovery:** Configure Atlas automated snapshots & point-in-time recovery prior to pilot; run periodic isolated restore drills.
- **Secret Rotation:** Rotate `OTP_SERVER_SECRET` anytime (5m TTL impact); rotate `ENCRYPTION_KEY` with 2h QR-expiry window; rotate `JWT_SECRET` in maintenance window (invalidates all active JWTs).
- **Rollback:** Revert Vercel/Render to prior known-good deploy artifact; **do not** run destructive DB commands.
