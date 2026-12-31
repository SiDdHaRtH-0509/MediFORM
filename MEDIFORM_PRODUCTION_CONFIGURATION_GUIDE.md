# MediFORM — Production Configuration Guide

**Generated:** 2026-12-30 (verified directly against repository files: `vercel.json`, `frontend/vercel.json`, `frontend/netlify.toml`, `backend/config/envValidation.js`, `backend/index.js`, `backend/app.js`, `frontend/src/services/api.js`)  
**Note:** Hosting dashboard values on Render/Vercel were **not** inspected in this session (no live secret values appear anywhere in this document).

---

## 1. Deployment Topology (Separate Frontend & Backend)

| Layer | Hosting Provider (per repo config) | Config File | Build / Start Command | Output / Proxy |
|---|---|---|---|---|
| **Frontend (Web)** | Vercel (primary) / Netlify (alt) | `vercel.json`, `frontend/vercel.json`, `frontend/netlify.toml` | `cd frontend && npm install && npm run build:web` | `frontend/dist`; proxies `/api/*` → `https://mediform-backend.onrender.com/api/*` |
| **Backend API** | Render (or Node.js host) | `backend/package.json`, `backend/index.js` | `cd backend && npm start` (`node index.js`) | Listens on `PORT` (default `5000`); serves `/api/*` |
| **Database** | MongoDB (e.g., Atlas) | `MONGODB_URI` | Managed service | Pool `5–25` connections, `serverSelectionTimeoutMS: 5000` |

> **Frontend & backend do NOT share environment variables.** Never place backend secrets in `EXPO_PUBLIC_*` variables or Vercel frontend environment settings.

---

## 2. Environment Variables Matrix

| Variable | Consumed By | Public / Secret | Required in Prod? | Validation Rule (`envValidation.js`) |
|---|---|---|---|---|
| `NODE_ENV` | Backend & Frontend build | Public | **Yes (`production`)** | Triggers fail-closed startup & disables offline mock fallback |
| `PORT` | Backend | Public | Optional (default `5000`) | Numeric port assigned by host |
| `MONGODB_URI` | Backend | **Secret** | **Yes** | Must not contain `<db_username>`/`<password>` placeholders; prod throws on connection failure unless `ALLOW_MEMORY_FALLBACK=true` |
| `JWT_SECRET` | Backend | **Secret** | **Yes** | Non-empty, `>= 32` chars, not matching known dev defaults (`mediform_super_secret_jwt_key_2026`, etc.) |
| `ENCRYPTION_KEY` (or `AES_SECRET_KEY`) | Backend | **Secret** | **Yes** | Non-empty, `>= 32` chars (or exact `64` hex chars for 32 bytes), no dev defaults |
| `OTP_SERVER_SECRET` | Backend | **Secret** | **Yes** | Non-empty, `>= 32` chars, no dev defaults |
| `CORS_ORIGIN` | Backend | Public | **Yes** | Comma-separated `http://` or `https://` origins; **wildcards (`*`) and malformed URLs rejected** |
| `APP_PUBLIC_URL` | Backend | Public | Recommended | Canonical base URL for QR handoff links (`https://mediform.health` default) |
| `SHOW_DEV_OTP` | Backend | Public flag | **MUST be unset/`false`** | If `'true'`, exposes OTP codes in API responses (security risk) |
| `MAX_JSON_BODY_SIZE` | Backend | Public | Optional (default `10mb`) | Express body parser cap |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Backend (`otpService.js`, `qrController.js`) | **Secret (`SMTP_PASS`)** | Required for live OTP/email delivery | Unconfigured → emails not sent (`devOtp` still suppressed in production!) |
| `TWILIO_ACCOUNT_SID` (+ carrier creds) | Backend (`transferController.js`) | **Secret** | Optional | Unset → `NATIVE_SMS_BRIDGE_AND_IN_APP` mode |
| `QR_SHARE_TTL_MINUTES` / `PIN_MAX_ATTEMPTS` | Backend | Public | Optional (defaults `120` / `5`) | QR session expiry & brute-force cap |
| `FOLLOWUP_CHECK_INTERVAL_MS` | Backend | Public | Optional (default `60000`) | Single-process scheduler tick |
| `SEED_DEMO_DATA` | Backend | Public flag | **MUST be unset/`false`** | Prevents seeding synthetic accounts in prod |
| `EXPO_PUBLIC_API_URL` | Frontend | Public | Optional | Defaults to `${origin}/api` on web, `http://localhost:5000/api` on localhost |
| `EXPO_PUBLIC_ALLOW_OFFLINE_DEMO` | Frontend | Public flag | **MUST be unset/`false`** | Ignored when `NODE_ENV === 'production'` |

---

## 3. Generating Strong Secrets

Run locally (never commit outputs):
```bash
node -e "console.log('JWT_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log('ENCRYPTION_KEY=' + require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log('OTP_SERVER_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"
```

---

## 4. Health Check & Startup Validation

- **Startup Gate:** `backend/index.js` calls `assertProductionEnvironment(process.env)` **before** connecting to MongoDB or listening. Invalid config exits non-zero without printing secret values.
- **Health Endpoint:** `GET /api/health` (zero PHI):
  - `200 OK` (`status: 'OK'`) when MongoDB is connected and schedulers healthy.
  - `200 OK` (`status: 'DEGRADED_SCHEDULER'`) if either scheduler is `STALE` or `ERROR`.
  - `503 Service Unavailable` (`status: 'DEGRADED_DB'`) if MongoDB is disconnected.
  - Reports `schedulers.mode: 'single_process_in_memory'` and `distributedLockConfigured: false` (updated in Phase 11 once MongoDB atomic lease locking is added).

---

## 5. Secret Rotation & Recovery Procedure

1. **JWT_SECRET:** Rotating immediately invalidates all active user JWTs; schedule maintenance window or re-login notice.
2. **OTP_SERVER_SECRET:** Rotating invalidates only in-flight 5-minute OTP challenges.
3. **ENCRYPTION_KEY:** Existing unexpired `QRSession.encryptedPayload` records cannot be decrypted with a new key; expire/revoke old QR sessions or support dual-key decryption during a 2-hour rotation window.
4. **Recovery if startup fails:** Inspect host stderr for `Production environment validation failed: ...` (errors list variable names and rules only — never secret values), fix the missing/weak variable in Render/host settings, and redeploy.

---

## 6. Verified Bundle Secret Scan

Scanned `frontend/dist/_expo/static/js/web/*.js` for `mediform_super_secret`, `mediform_otp_pepper`, `default_secret_key_32`, `MONGODB_URI`, `SMTP_PASS`, and `TWILIO_AUTH_TOKEN`: **`0` matches**.
