# PHASE 11.3.1C — PRODUCTION SECRET READINESS

**Date:** 30 December 2026  
**Policy:** Zero production secrets generated, printed, stored, or rotated in this phase.

---

## 1. Required Secret & Config Format Matrix

| Variable | Required In | Format / Entropy Requirement | Current Local Guard |
|---|---|---|---|
| `NODE_ENV` | Staging / Prod | Exact string `staging` or `production` | Triggers strict mode |
| `PORT` | Staging / Prod | Integer (`10000` on Render) | Default `5000` locally |
| `MONGODB_URI` | Staging / Prod | Valid `mongodb+srv://` or `mongodb://` (non-localhost, non-placeholder) | **Gap:** Missing from `envValidation.js` |
| `JWT_SECRET` | Staging / Prod | Unique random string `>= 32` chars (64 hex chars recommended); defaults rejected | `envValidation.js` rejects defaults; `authController.js`/`authMiddleware.js` need `staging` added |
| `OTP_SERVER_SECRET` | Staging / Prod | Unique random string `>= 32` chars (64 hex chars recommended); defaults rejected | Enforced in both `staging` & `production` |
| `ENCRYPTION_KEY` (alias: `AES_SECRET_KEY`) | Staging / Prod | Unique random string `>= 32` chars (64 hex chars = 32 bytes if hex); defaults rejected | `cryptoService.js` hashes via `SHA-256` to derive 32-byte AES-256-GCM key |
| `CORS_ORIGIN` | Staging / Prod | Comma-separated exact `https://` origin(s); no `*` | Enforced in both `staging` & `production` |
| `SMTP_HOST/PORT/SECURE/USER/PASS/FROM` | Optional (needed for live OTP email) | Dedicated provider credentials (separate staging sandbox vs prod) | Sanitized error logging in `otpService.js` |
| `TWILIO_*` | Optional (not implemented) | Leave unset until carrier adapter is built | Reports `SMS_NOT_CONFIGURED` |

---

## 2. `ENCRYPTION_KEY` vs. `AES_SECRET_KEY` Compatibility & Migration Safety

All references verified across `backend/`:
- `cryptoService.js:11`: `process.env.ENCRYPTION_KEY || process.env.AES_SECRET_KEY || ''`
- `envValidation.js:71`: `env.ENCRYPTION_KEY || env.AES_SECRET_KEY || ''`
- `backend/render.yaml:19`: defines **`AES_SECRET_KEY`** (`generateValue: true`)
- `backend/render.staging.yaml:26`: defines **`ENCRYPTION_KEY`** (`generateValue: true`)
- `backend/.env.example:5` & `backend/.env.staging.example:12`: define **`ENCRYPTION_KEY`**

**Critical Data-Safety Rule:**
- Renaming the env var name from `AES_SECRET_KEY` to `ENCRYPTION_KEY` while preserving the **exact same string value** is **100% compatible** with existing encrypted QR/transfer records.
- **Changing the secret value itself** invalidates decryption of all previously encrypted AES-256-GCM payloads (requires a documented decrypt-with-old / re-encrypt-with-new migration before rotation!).
- **Recommended convention:** Keep the dual-name fallback (`ENCRYPTION_KEY || AES_SECRET_KEY`) indefinitely for compatibility, and use `ENCRYPTION_KEY` for new deployments.
