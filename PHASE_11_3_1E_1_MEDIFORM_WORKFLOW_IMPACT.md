# PHASE 11.3.1E.1 — MEDIFORM WORKFLOW IMPACT

**Date:** 30 December 2026

| # | Workflow | Key Files | Incompatibility / Required Change | Regression Tests Needed | Risk |
|---|---|---|---|---|---|
| 1 | Authentication & sessions | `User.js`, `authController.js`, `authMiddleware.js` | **`User.js:150` `pre('save')` uses `next()`** → convert to pure `async function()` | Register, login, password hash, unchanged-password save, error throw | **High** (fixed by 1-function edit) |
| 2 | OTP verification | `OTPChallenge.js`, `otpService.js` | None (`updateMany` uses plain `$set`) | Challenge create/verify/expiry/lockout | Low |
| 3 | Doctor profiles & verification | `DoctorCredentialVerification.js`, `doctorProfileController.js` | Verify `isValid(id)` & `.populate('doctorId')` | Submit/review/numeric ID rejection | Low |
| 4 | Hospital memberships & RBAC | `User.js`, `authMiddleware.js` | Same `User.js:150` fix | Role checks & deactivated user lockout | Medium |
| 5 | Multi-hospital tenant isolation | `referralController.js`, `transferController.js` | None expected | `phase11MultiHospital.test.js` (3 hospitals) | Low |
| 6 | Patient records | `User.js`, `Transfer.js`, `Screening.js` | Same `User.js:150` fix | Patient create/read/isolation | Low |
| 7 | Referral creation & updates | `Referral.js`, `referralController.js` | Verify `isValid(receivingDoctorId)` & 3 `.populate()` calls | Full lifecycle + numeric ID test | Low |
| 8 | Transfer creation & lifecycle | `Transfer.js`, `transferController.js` | Verify `.toObject()` spread compatibility | Transfer create/update/48h archive | Low |
| 9 | Consent enforcement | `Consent.js`, `consentService.js` | None (`updateMany` uses plain `$set`) | Grant/revoke/QR invalidation | Low |
| 10 | QR verification & revocation | `QRSession.js`, `qrController.js` | Plain `String` UUID unaffected; verify `.toObject()` | Generate/validate/revoke/PIN lockout | Low |
| 11 | `SchedulerLease` acquire & renew | `SchedulerLease.js`, `schedulerLeaseService.js` | Migrate `{ new: true }` → `{ returnDocument: 'after' }` (lines 24, 103, 156) | Atomic race, renew, cooldown, **2-OS-process test** | **Medium** (concurrency critical) |
| 12 | Fencing-token enforcement | `schedulerLeaseService.js` | Verify `$inc: { fencingToken: 1 }` & `exists()` in `assertLeaseHeld()` | Stale owner renew/release/mutation abort | **Medium** |
| 13 | Notification idempotency | `Notification.js`, `notificationService.js` | `new mongoose.Types.ObjectId().toString()` & `11000` catch | Duplicate event race & `updateMany` | Low |
| 14 | Audit logging | `AuditLog.js`, `auditService.js` | None | Audit creation & redaction | Low |
| 15 | Account deactivation & deletion | `User.js`, `userController.js` | Same `User.js:150` fix | Deactivation & token revocation | Low |
