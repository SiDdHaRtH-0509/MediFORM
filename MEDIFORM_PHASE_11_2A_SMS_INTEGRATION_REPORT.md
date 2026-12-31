# MEDIFORM — PHASE 11.2A SMS INTEGRATION REPORT (`P11.1-SEC-02`)

**Date:** 30 December 2026  
**Finding ID:** `P11.1-SEC-02`  
**Initial Status:** `FAIL` (`gatewayMode: 'CARRIER_GATEWAY'` returned when `TWILIO_ACCOUNT_SID` set despite zero Twilio SDK/code)  
**Retest Status:** `PASS` (capability accuracy & boundary verified locally; live carrier SMS remains `NOT IMPLEMENTED` / `NOT TESTED`)

---

## 1. Architecture Inspection Findings

- `backend/package.json` contains **no** `twilio` dependency and no other carrier SMS SDK.
- No SMS delivery webhook or callback endpoint exists.
- `CARRIER_GATEWAY` existed only in `backend/controllers/transferController.js:1249` as a misleading API label:
  `gatewayMode: process.env.TWILIO_ACCOUNT_SID ? 'CARRIER_GATEWAY' : 'NATIVE_SMS_BRIDGE_AND_IN_APP'`
- `sendEmergencySms` also:
  - Created an in-app notification typed `EMERGENCY_SMS_SENT` titled `Emergency SMS Sent` even though no server SMS was sent.
  - Wrote an audit event `EMERGENCY_SMS_DISPATCHED`.
  - Incremented SMS usage quota (`recordSmsUsage`) even though no carrier submission occurred.

**Classification:** Misleading capability label for an unimplemented integration.

## 2. Corrections Implemented

No Twilio dependency was installed, and no fake carrier responses were added.

| File | Change |
|---|---|
| `backend/services/smsProviderService.js` *(new)* | Clean minimal SMS provider boundary with `SMS_DELIVERY_STATUS` (`SMS_NOT_CONFIGURED`, `SMS_PROVIDER_UNAVAILABLE`, `SMS_SIMULATED`, `SMS_SUBMISSION_PENDING`), `getSmsProviderStatus()`, and `submitSms()`. Never claims `SENT` or `DELIVERED`, never logs raw phone numbers or bodies. |
| `backend/models/Notification.js` | Added `'EMERGENCY_SMS_PREPARED'` to `notificationType` enum (retaining `'EMERGENCY_SMS_SENT'` only for backward compatibility with existing records). |
| `backend/controllers/transferController.js` | Wired `submitSms()` into `sendEmergencySms`. Returns accurate `gatewayMode`, `deliveryStatus`, `smsSubmittedToCarrier: false`, `smsDelivered: false`, `inAppNotificationCreated`, and `providerReason`. Uses deterministic `eventId` (SHA-256 of phone + message) for idempotent in-app notifications. Uses `EMERGENCY_SMS_PREPARED` for both notification and audit action (zero raw phone/message body in audit log). Only calls `recordSmsUsage()` if `smsResult.accepted === true`. Preserves `phone`, `smsUri`, `smsBody`, `target`, and `incidentMessages` for native device SMS handoff. |
| `frontend/src/components/emergency/EMSTelemetryDashboard.jsx` | Updated clinician status feedback to display `Not carrier-sent (<deliveryStatus>)` when `smsDelivered` is `false`. |
| `frontend/src/services/api.js` | Updated gated dev-only offline fallback for `/emergency-sms` to return `SMS_NOT_CONFIGURED`, `smsSubmittedToCarrier: false`, and `smsDelivered: false`. |

## 3. Repository-Wide Cleanup Verification

- `Select-String` across `backend/` and `frontend/src/` (excluding `node_modules`, `dist`, `tests`): **`0` matches** for `CARRIER_GATEWAY`.
- Secret/label scan on built `frontend/dist`: **`0` matches** for `CARRIER_GATEWAY`.

## 4. Verification Results (`backend/tests/phase11_2aHardening.test.js`)

| Check | Result |
|---|---|
| Unconfigured env → `gatewayMode: 'SMS_NOT_CONFIGURED'`, `deliverySupported: false` | `PASS` |
| `TWILIO_ACCOUNT_SID` set without SDK → `gatewayMode: 'SMS_PROVIDER_UNAVAILABLE'`, never `CARRIER_GATEWAY` | `PASS` |
| `submitSms()` missing phone/body → `accepted: false`, `delivered: false`, `MISSING_DESTINATION_NUMBER` | `PASS` |
| `submitSms()` with `TWILIO_ACCOUNT_SID` → `accepted: false`, `submittedToCarrier: false`, `delivered: false` | `PASS` |
| `POST /api/transfers/:id/emergency-sms` retry → deterministic idempotency produces `1` in-app notification | `PASS` |
| `AuditLog` (`EMERGENCY_SMS_PREPARED`) excludes raw phone number and message body | `PASS` |
| Existing `productionEmsAndSubscriptions.test.js` SMS URI handoff regression | `PASS` |
| Live carrier SMS delivery (Twilio) | `NOT TESTED` (NOT IMPLEMENTED) |

## 5. Future Provider Integration Boundary

`backend/services/smsProviderService.js` provides a single integration seam for a future authorized carrier adapter (credential validation, submission, response mapping, error classification, idempotency key, delivery status callbacks, and safe logging). Until such an adapter is explicitly implemented, configured, and tested against a real staging account, MediFORM reports SMS strictly as `SMS_NOT_CONFIGURED` or `SMS_PROVIDER_UNAVAILABLE`.
