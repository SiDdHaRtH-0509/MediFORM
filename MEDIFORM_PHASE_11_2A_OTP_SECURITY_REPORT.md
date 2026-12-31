# MEDIFORM — PHASE 11.2A OTP SECURITY REPORT (`P11.1-SEC-01`)

**Date:** 30 December 2026  
**Finding ID:** `P11.1-SEC-01`  
**Initial Status:** `FAIL` (raw 6-digit OTP printed to stdout when `NODE_ENV !== 'test'`)  
**Retest Status:** `PASS` (local verification only; live SMTP inbox delivery remains `NOT TESTED`)

---

## 1. Root Cause Analysis

In `backend/services/otpService.js`:
1. `const env = process.env.NODE_ENV || 'development';` defaulted missing/undefined `NODE_ENV` to `'development'`.
2. `if (env !== 'test')` executed in `staging`, `production`, `development`, and `undefined` whenever SMTP was unconfigured or failed — writing raw 6-digit OTP codes and recipient emails to stdout.
3. `devOtp` in `createChallenge()` checked `process.env.SHOW_DEV_OTP === 'true' || process.env.NODE_ENV === 'test'`, allowing `SHOW_DEV_OTP=true` to expose raw OTPs in API JSON outside `development`.
4. `getOtpSecret()` only rejected missing/default secrets when `NODE_ENV === 'production'` (not `staging`).
5. SMTP delivery logs printed raw recipient email addresses and raw `err.message`.

## 2. Exact Corrections (`backend/services/otpService.js`)

| Change | Behaviour |
|---|---|
| `shouldLogDevOtp(envObj)` | Returns `true` **only** when `NODE_ENV === 'development' && ALLOW_DEV_OTP_LOG === 'true'`. Defaults to `false`. Ignored in `test`, `staging`, `production`, `undefined`, and unknown values. |
| `shouldExposeDevOtp(envObj)` | Returns `true` **only** in `test` (for automated test fixtures) or when `NODE_ENV === 'development' && SHOW_DEV_OTP === 'true'`. Never in `staging`, `production`, or `undefined`. |
| `getOtpSecret()` | Rejects missing, default, or `<32`-char `OTP_SERVER_SECRET` in both `production` and `staging`. |
| `classifySmtpError(err)` | Maps SMTP failures to safe category tokens (`SMTP_EAUTH`, `SMTP_TIMEOUT`, `SMTP_DELIVERY_ERROR`, etc.) without exposing raw errors, credentials, or OTPs. |
| Sanitized logging | Replaced raw target email + OTP logs with `[OTP_DELIVERY] Provider: SMTP \| Status: SUBMITTED/FAILED \| Purpose: ...` and `[OTP_DELIVERY] Provider: NONE \| Status: NOT_DELIVERED \| Purpose: ...` (suppressed in `test` to keep logs clean). Explicit opt-in dev log prints `[DEV_OTP_ONLY] Purpose: ... \| OTP Code: ...` without target email. |

## 3. Repository-Wide Logging Audit

Searched `backend/` and `frontend/src/` (excluding `node_modules`, `dist`, `tests`) for `console.(log|info|warn|error|debug)` and sensitive terms (`otp`, `pin`, `rawPin`, `resetCode`, `password`, `req.body`):
- No other service, middleware, or controller logs raw OTPs, PINs, passwords, or password-reset tokens.
- `authController.js` already returns uniform `forgot-password` responses outside `NODE_ENV=test`.
- `qrController.js:828` logs only `mailErr.message` when optional email dispatch fails (no raw PIN or token).

## 4. Verification Results

Executed via `backend/tests/phase11_2aHardening.test.js` (8/8 OTP tests passed):

| Scenario | Raw OTP in stdout/stderr | Raw email in logs | `devOtp` in response | Status |
|---|---|---|---|---|
| `development` (flag unset / default) | No | No | `undefined` (flag unset) | `PASS` |
| `development` + `ALLOW_DEV_OTP_LOG=true` | Yes (documented `[DEV_OTP_ONLY]` only) | No | N/A | `PASS` |
| `test` + `ALLOW_DEV_OTP_LOG=true` + `SHOW_DEV_OTP=true` | No | No | Test fixture only | `PASS` |
| `staging` + `ALLOW_DEV_OTP_LOG=true` + `SHOW_DEV_OTP=true` | No | No | `undefined` | `PASS` |
| `production` + `ALLOW_DEV_OTP_LOG=true` + `SHOW_DEV_OTP=true` | No | No | `undefined` | `PASS` |
| `undefined` `NODE_ENV` + `ALLOW_DEV_OTP_LOG=true` + `SHOW_DEV_OTP=true` | No | No | `undefined` | `PASS` |
| SMTP failure (`127.0.0.1:1`) in `production` | No | No | `undefined` | `PASS` |
| `POST /api/auth/forgot-password` in `staging` | No | No | `undefined` | `PASS` |
| `getOtpSecret()` rejects missing secret in `staging` & `production` | N/A | N/A | N/A | `PASS` |
| End-to-end `createChallenge()` → `verifyOTP()` | N/A | N/A | Works | `PASS` |

Additional confirmation during full regression (`npm test`): `auditSecurityHardening.test.js` and `phase10Hardening.test.js` both emitted `[OTP_DELIVERY] Provider: NONE | Status: NOT_DELIVERED | Purpose: PASSWORD_RESET` under `NODE_ENV=production` with zero OTP codes printed.

## 5. Remaining Limitations

- Live SMTP inbox delivery against a real staging mailbox remains `NOT TESTED` (requires Phase 11.2B staging credentials and controlled test inbox).
- `ALLOW_DEV_OTP_LOG` is documented strictly as a local development-only flag and must never be configured in staging or production.
