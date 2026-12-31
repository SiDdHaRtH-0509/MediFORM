# PHASE 11.3.1C — BACKEND RECOVERY EXECUTION PLAN

**Date:** 30 December 2026  
**Status:** Ready for founder approval. **No production env vars, code, Atlas clusters, Render services, or Git state changed.**

---

## 1. Execution Sequence (After Explicit Approval)

1. **Local Fail-Closed Code Hardening (1 PR / approved branch):**
   - Update `backend/config/envValidation.js` to reject missing, placeholder, or localhost `MONGODB_URI` in `staging`/`production` (never printing the URI).
   - Remove unconditional `'mongodb://localhost:27017/mediform'` fallback in `backend/index.js` for strict envs.
   - Lazy-require `mongodb-memory-server` inside `startInMemoryDatabase()`.
   - Add `NODE_ENV === 'staging'` check to `authController.js:9` and `authMiddleware.js:6`.
   - Apply non-breaking dependency patches (`mongoose >=8.24.14`, `nodemailer >=10.1.4`, transitive patch bumps — no `--force`).
   - Run full `npm test` (`19/19` suites) + `npm audit`.
2. **Founder-Side Atlas & Render Setup (no secrets in chat):**
   - Verify or provision dedicated **MongoDB Atlas** cluster (target `ap-southeast-1` Singapore), least-privilege user, restricted IP access list.
   - Set on Render service (**staging first**, then approved prod): `NODE_ENV`, `MONGODB_URI`, unique `JWT_SECRET`, unique `OTP_SERVER_SECRET`, existing or unique `ENCRYPTION_KEY` *(do NOT rotate an existing prod key without re-encryption migration!)*, exact `CORS_ORIGIN`, `APP_PUBLIC_URL`, and dedicated SMTP credentials.
3. **Deploy Approved Branch to Render Staging First** (after Git approval).

---

## 2. Backend Recovery Validation Matrix (Synthetic Data Only)

| Scenario | Expected Result |
|---|---|
| Missing `MONGODB_URI` in `production`/`staging` | Fails startup immediately with `"MONGODB_URI is required..."` (never tries `localhost:27017`, never logs URI) |
| Invalid MongoDB credentials | Fails startup with sanitized auth error; zero password in logs |
| Unavailable database while running | `GET /health` → `200 ALIVE`; `GET /ready` → `503 DEGRADED_DB`; `GET /api/health` → `503` |
| Missing/default `JWT_SECRET` / `ENCRYPTION_KEY` / `OTP_SERVER_SECRET` | Fails startup cleanly citing variable name only |
| Valid Atlas connection | `GET /ready` → `200`, `ready: true`, `databaseReady: true` |
| Auth / OTP / Hospital isolation / Referrals / Transfers | Synthetic E2E smoke test passes across isolated accounts; zero OTPs in Render logs |

---

## 3. Do-Not-Proceed Guardrails

- Do **not** declare backend recovery complete until the **deployed** Render service reports `GET /ready` → `200` connected to the intended Atlas database.
- Do **not** rotate an existing production `ENCRYPTION_KEY` / `AES_SECRET_KEY` without decrypt/re-encrypt migration.
- Do **not** redeploy Vercel production until the backend passes `/ready` and the staging frontend verifies end-to-end.
