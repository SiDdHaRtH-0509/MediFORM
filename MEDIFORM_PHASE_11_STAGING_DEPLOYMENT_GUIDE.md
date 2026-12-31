# MediFORM — Phase 11 Staging Deployment Guide

See [MEDIFORM_PRODUCTION_CONFIGURATION_GUIDE.md](file:///c:/Users/clsid/MediForm/MEDIFORM_PRODUCTION_CONFIGURATION_GUIDE.md) for the complete environment-variable matrix, secret generation commands, and rotation runbook.

## Staging Rollout Checklist (Pre-Pilot)
1. **Isolated Staging Database:** Provision dedicated MongoDB Atlas staging cluster (never point staging at production patient data).
2. **Mandatory Backend Env Vars:** Set `NODE_ENV=production`, unique 32+ char `JWT_SECRET`, `ENCRYPTION_KEY` (64 hex chars or 32+ char string), `OTP_SERVER_SECRET`, and explicit `CORS_ORIGIN=https://<staging-frontend-origin>` (no `*`).
3. **Prohibit Dev Flags:** Ensure `SHOW_DEV_OTP`, `SEED_DEMO_DATA`, and `EXPO_PUBLIC_ALLOW_OFFLINE_DEMO` are unset or `false`.
4. **External Providers:** Configure staging SMTP sandbox + Twilio test account and verify real OTP/alert delivery before clinical trials.
5. **Distributed Scheduler:** MongoDB atomic `SchedulerLease` collection auto-creates unique index on `leaseName`. Verify `GET /api/health` returns `status: 'OK'`, `schedulers.mode: 'mongo_atomic_lease'`, and `distributedLockConfigured: true`.
6. **Multi-Instance Safety:** Test 2 staging replicas simultaneously against the same MongoDB staging cluster and confirm `SchedulerLease.runCount` increments once per tick window.
7. **Rollback Plan:** Keep prior Vercel/Render release artifacts available; rotate `JWT_SECRET` only during planned maintenance windows.
