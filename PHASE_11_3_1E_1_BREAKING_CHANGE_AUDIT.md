# PHASE 11.3.1E.1 — BREAKING CHANGE AUDIT

**Date:** 30 December 2026  
**Scope:** Complete scan of `backend/` (excluding `node_modules` and `tests`)

| Category | Pattern Checked | Matches Found | Impact / Action Required | Verified / Inferred |
|---|---|---|---|---|
| **A. Middleware `next()`** | `.pre(`, `.post(`, `isAsync` | **1 match:** `backend/models/User.js:150` (`userSchema.pre('save', async function(next) { ... next(); })`) | **BREAKING (Mandatory):** Remove `next` param, `return;` instead of `return next();`, let thrown errors propagate naturally | **Verified** |
| **B. Validation APIs** | `doValidate()` | `0` | None | **Verified** |
| **C. Update pipelines** | `updateOne`, `updateMany`, `findOneAndUpdate` w/ array | `0` array pipelines (all 11 update calls use plain objects like `{ $set: ... }`) | None (`updatePipeline: true` not needed) | **Verified** |
| **D. `{ new: true }` deprecation** | `findOneAndUpdate(..., { new: true })` | **6 matches:** `schedulerLeaseService.js` (lines 24, 103, 156), `subscriptionController.js` (lines 278, 340), `runDemoScenario.js` (line 471) | **Deprecation warning (Recommended):** Replace with `{ returnDocument: 'after' }` | **Verified** |
| **E. ObjectId checks** | `mongoose.Types.ObjectId.isValid()` | **4 matches:** `doctorProfileController.js` (682, 770), `referralController.js` (199, 579) | Low risk — all accept HTTP string IDs/params (verify numeric inputs rejected cleanly in tests) | **Verified** |
| **F. Callbacks / `promiseOrCallback`** | `promiseOrCallback`, `isAsync`, callbacks | `0` | None | **Verified** |
| **G. UUID & BSON** | `Schema.Types.UUID`, `uuid` | `0` `Schema.Types.UUID` (`QRSession.uuid` & `Referral.qrSessionUuid` are plain `String`) | None | **Verified** |
| **H. Transactions / Plugins / Virtuals / Aggregation** | `startSession`, `withTransaction`, `.plugin(`, `.virtual(`, `.aggregate(`, `strictQuery` | `0` | None | **Verified** |
| **I. `.populate()` & `.toObject()`** | 12 `.populate()` calls, 5 `.toObject()` calls | Present in `doctorProfileController.js`, `referralController.js`, `screeningController.js`, `qrController.js`, `transferController.js` | Low risk — verify under Mongoose 9 regression suite | **Inferred** (test in 11.3.1E.2) |
