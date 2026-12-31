# PHASE 11.3.1C — MONGODB ROOT CAUSE REPORT

**Project:** MediFORM  
**Date:** 30 December 2026  
**Observed Render Failure:** `Production MongoDB connection failed: connect ECONNREFUSED ::1:27017, connect ECONNREFUSED 127.0.0.1:27017`  
**Execution Mode:** Read-only root-cause investigation. **Zero source edits, zero env changes, zero Atlas/Render changes, zero Git stage/commit/push.**

---

## 1. Confirmed Root Cause

The Render error is **directly caused** by two compounding configuration defects:

1. **Silent localhost fallback in `backend/index.js` (line 11 in `HEAD`, line 12 locally):**
   ```js
   const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/mediform';
   ```
   When `MONGODB_URI` is **unset or empty** in the Render environment, the backend silently falls back to `mongodb://localhost:27017/mediform`. Because that string does **not** contain `<db_username>` or `<password>`, `isPlaceholderUri` evaluates to `false`, so Mongoose attempts to connect to loopback (`::1:27017` and `127.0.0.1:27017`) inside the Render container — where no MongoDB daemon runs — throwing `Production MongoDB connection failed: connect ECONNREFUSED ::1:27017, connect ECONNREFUSED 127.0.0.1:27017`.
2. **Missing `MONGODB_URI` check in `envValidation.js`:** Even the local uncommitted `backend/config/envValidation.js` validates `JWT_SECRET`, `ENCRYPTION_KEY`/`AES_SECRET_KEY`, `OTP_SERVER_SECRET`, and `CORS_ORIGIN`, **but does NOT validate `MONGODB_URI`**.
3. **Why Render printed secret *warnings* instead of failing closed:** `git show HEAD:backend/index.js` confirms committed `HEAD` (`63725af`) still contains the older warning-only `validateProductionEnvironment()` (`[SECURITY WARNING] Default JWT_SECRET detected...`, `[SECURITY WARNING] Default ENCRYPTION_KEY detected...`), confirming **Render is building committed `HEAD` (`63725af`)** — not the uncommitted local Phases 10–11.2B fail-closed code — **and** confirming `JWT_SECRET` and `ENCRYPTION_KEY`/`AES_SECRET_KEY` are unset or set to defaults on that Render service.

---

## 2. Secondary Production Startup Hazard Discovered

- **`backend/index.js:5` unconditionally imports `mongodb-memory-server`**, which is listed under **`devDependencies`** in `backend/package.json`. On any production install omitting `devDependencies` (`npm ci --omit=dev` / `NODE_ENV=production`), startup will fail with `MODULE_NOT_FOUND` unless moved to a lazy `require('mongodb-memory-server')` inside `startInMemoryDatabase()`.

---

## 3. Companion Deliverables

1. [PHASE_11_3_1C_DATABASE_CONFIGURATION_AUDIT.md](file:///c:/Users/clsid/MediForm/PHASE_11_3_1C_DATABASE_CONFIGURATION_AUDIT.md)
2. [PHASE_11_3_1C_PRODUCTION_SECRET_READINESS.md](file:///c:/Users/clsid/MediForm/PHASE_11_3_1C_PRODUCTION_SECRET_READINESS.md)
3. [PHASE_11_3_1C_DEPENDENCY_SECURITY_AUDIT.md](file:///c:/Users/clsid/MediForm/PHASE_11_3_1C_DEPENDENCY_SECURITY_AUDIT.md)
4. [PHASE_11_3_1C_BACKEND_RECOVERY_EXECUTION_PLAN.md](file:///c:/Users/clsid/MediForm/PHASE_11_3_1C_BACKEND_RECOVERY_EXECUTION_PLAN.md)

---

## 4. Final Verdict

### **`DATABASE CONFIGURATION ISSUE CONFIRMED — READY FOR APPROVED CORRECTION.`**

*(Backend recovery is NOT claimed until the actual deployed Render service successfully connects to its intended MongoDB Atlas database and passes `/ready`.)*
