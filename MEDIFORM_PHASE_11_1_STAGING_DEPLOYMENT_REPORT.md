# MediFORM — Phase 11.1 Staging Deployment Report

**Date:** 2026-12-30  
**Actual Cloud Staging Status:** **`BLOCKED`** — No isolated cloud staging environment, staging MongoDB URI, or Render/Vercel CLI access is available in this workspace. Production URL (`https://mediform-backend.onrender.com/api` in `vercel.json`) was **NOT** touched.

## Verification Distinction
| Check | Level | Result | Evidence |
|---|---|---|---|
| Deployment manifests inspected (`vercel.json`, `frontend/vercel.json`, `frontend/netlify.toml`, `backend/render.yaml`) | Code exists | **PASS (gaps noted)** | `render.yaml` lacks staging service, `healthCheckPath`, `numInstances`, `SMTP_*` |
| Fail-closed startup (`missing_all_secrets`, `default_jwt_secret`, `wildcard_cors`, `malformed_hex_enc_key`) | Independent local child-process test | **PASS** (`exitCode: 1`, `secretLeakedInLogs: false`) | `phase11_evidence/phase11_1_checks.json` |
| Frontend bundle secret scan (`frontend/dist`) | Local build artifact check | **PASS** (`0` matches) | `Select-String` scan |
| Live cloud staging deploy / env verification | Deployed staging | **BLOCKED** | No staging hosting credentials/URL |

## Environment Variable Matrix (Names & Validation — Zero Secret Values)
| Name | Consumer | Class | Required (Prod) | Validation | Failure Behaviour |
|---|---|---|---|---|---|
| `NODE_ENV` | Backend/Frontend | Public | Yes (`production`) | `envValidation.js` | Activates fail-closed mode |
| `JWT_SECRET` | `authMiddleware`, `authController` | Secret | Yes | `>=32` chars, no defaults | Exit `1` on startup |
| `ENCRYPTION_KEY` / `AES_SECRET_KEY` | `cryptoService` | Secret | Yes | `>=32` chars (or 64 hex) | Exit `1` on startup |
| `OTP_SERVER_SECRET` | `otpService` | Secret | Yes | `>=32` chars, no defaults | Exit `1` on startup |
| `CORS_ORIGIN` | `app.js` | Public | Yes | Valid `http(s)` origins, no `*` | Exit `1` on startup |
| `MONGODB_URI` | `index.js` | Secret | Yes | Real Atlas/Mongo URI | Throws on connect fail in prod |
| `SMTP_HOST/PORT/SECURE/USER/PASS/FROM` | `otpService`, `qrController` | Secret (`PASS`) | For real email | Checked before send | Logs fail (P1 stdout OTP leak — see Security report!) |
| `TWILIO_ACCOUNT_SID` | `transferController.js:1249` | Secret | Optional | Label check only | **NOT implemented (no Twilio SDK)** |
