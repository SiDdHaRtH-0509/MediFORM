# MEDIFORM — PHASE 11.2B ENVIRONMENT & SECRET SECURITY REPORT

**Date:** 30 December 2026  
**Status:** Local staging fail-closed guards **`PASS`**; Cloud staging env verification **`BLOCKED`** (not yet provisioned)

---

## 1. Masked Environment Variable Inventory

*No secret values are printed or stored anywhere in this repository.*

### 1.1 Required Backend Secrets (`NODE_ENV=staging` or `production`)

| Variable | Consumer | Validation | Failure Behaviour | Local Template |
|---|---|---|---|---|
| `MONGODB_URI` | `backend/index.js` | Must be non-placeholder in `staging` & `production` | Throws on startup (no silent in-memory fallback) | `backend/.env.staging.example` |
| `JWT_SECRET` | `envValidation.js`, `authMiddleware.js` | `>=32` chars; known defaults rejected | Throws on startup | `backend/.env.staging.example` |
| `OTP_SERVER_SECRET` | `envValidation.js`, `otpService.js` | `>=32` chars; known defaults rejected | Throws on startup & on HMAC call | `backend/.env.staging.example` |
| `ENCRYPTION_KEY` (or `AES_SECRET_KEY`) | `envValidation.js`, `cryptoService.js` | `>=32` chars; 64 hex chars if hex; defaults rejected | Throws on startup & on encrypt/decrypt | `backend/.env.staging.example` |

### 1.2 Required Backend Configuration

| Variable | Consumer | Staging Value | Notes |
|---|---|---|---|
| `NODE_ENV` | `app.js`, `envValidation.js`, `index.js`, `otpService.js`, `cryptoService.js` | `staging` | Triggers strict fail-closed validation, CORS allowlist, HSTS, OTP suppression |
| `PORT` | `backend/index.js` | `10000` (Render) | Non-secret |
| `CORS_ORIGIN` | `app.js`, `envValidation.js` | Exact staging Vercel origin(s) | Wildcards (`*`) and malformed URLs rejected on startup |
| `APP_PUBLIC_URL` | QR / link builders | Exact staging Vercel origin | Must not point to production domain |
| `SEED_DEMO_DATA` | `backend/index.js` | `false` | Use `seedStagingHospitals.js` intentionally instead |
| `ALLOW_DEV_OTP_LOG` | `otpService.js` | `false` | Ignored in `staging`, `production`, `test`, `undefined` |
| `SHOW_DEV_OTP` | `otpService.js` | `false` | Ignored in `staging`, `production`, `undefined` |

### 1.3 Optional Backend Integrations

| Variable | Status | Notes |
|---|---|---|
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Optional (dedicated staging sandbox) | Never reuse production SMTP credentials |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | **Not implemented** | Leave unset (`SMS_NOT_CONFIGURED`); if set without SDK, reports `SMS_PROVIDER_UNAVAILABLE` |

### 1.4 Frontend Public Configuration (`frontend/.env.staging.example`)

| Variable | Purpose | Secret? |
|---|---|---|
| `EXPO_PUBLIC_APP_ENV` | Set to `staging` → displays `MEDIFORM STAGING` banner and disables production API fallback | Public |
| `EXPO_PUBLIC_API_URL` | Exact staging backend API URL (`https://<staging-backend>/api`) | Public |
| `EXPO_PUBLIC_ALLOW_OFFLINE_DEMO` | Must be `false` in staging/production | Public |

---

## 2. Verification Evidence

- **`envValidation.js`** rejects missing/default/weak secrets & wildcard CORS when `NODE_ENV=staging` (`phase11_2bStagingReadiness.test.js`: `PASS`).
- **`cryptoService.js`** throws when `ENCRYPTION_KEY`/`AES_SECRET_KEY` missing in `staging` (`PASS`).
- **`otpService.js`** throws on missing `OTP_SERVER_SECRET` in `staging` & `production`, never logs OTPs even if `ALLOW_DEV_OTP_LOG=true`, and never returns `devOtp` even if `SHOW_DEV_OTP=true` (`phase11_2aHardening.test.js`: `PASS`).
- **`frontend/dist` bundle scan:** `0` matches for `JWT_SECRET`, `OTP_SERVER_SECRET`, `ENCRYPTION_KEY`, `AES_SECRET_KEY`, `SMTP_PASS`, `TWILIO_AUTH_TOKEN`, `MONGODB_URI`, `CARRIER_GATEWAY`, or `ALLOW_DEV_OTP_LOG` (`PASS`).
- **Actual cloud staging env vars:** `BLOCKED` (no deployed Render/Vercel staging services exist yet).
