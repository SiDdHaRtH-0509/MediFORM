# PHASE 11.3.1C — DATABASE CONFIGURATION AUDIT

**Date:** 30 December 2026

---

## 1. Environment Variable Mapping

| Question | Verified Finding |
|---|---|
| Which variable supplies MongoDB? | `MONGODB_URI` (consistent across `index.js`, `render.yaml`, `render.staging.yaml`, `.env.example`, `.env.staging.example`, `seedStagingHospitals.js`) |
| Why did Render hit localhost? | `index.js:12` defaults missing `MONGODB_URI` to `'mongodb://localhost:27017/mediform'`, and `envValidation.js` does not reject missing/localhost URIs |
| Is there an existing Atlas config? | **No verified Atlas URI** on disk (`backend/.env` is placeholder; no Atlas CLI/auth) |
| Are staging and production separated? | Locally **yes** (`backend/render.staging.yaml`, `backend/.env.staging.example`, `seedStagingHospitals.js`); in cloud **not verified** |
| Localhost fallback risk? | **YES** — `index.js:12` silently falls back to `mongodb://localhost:27017/mediform` in ALL environments when `MONGODB_URI` is unset |

---

## 2. Required Fix Before Redeploy (Design Only — Not Applied Yet)

1. Remove the silent localhost default in `backend/index.js` for strict environments (`staging` and `production`).
2. Add `MONGODB_URI` validation to `backend/config/envValidation.js`:
   - Reject missing/empty values in `staging` and `production`.
   - Reject placeholder patterns (`<db_username>`, `<password>`, `localhost`, `127.0.0.1`, `::1`).
   - Require `mongodb://` or `mongodb+srv://` scheme.
   - **Never** log or include the URI value in the error message (report variable name + reason only).
3. Lazy-require `mongodb-memory-server` inside `startInMemoryDatabase()` (never top-level in `index.js:5`).
4. Ensure `authController.js:9` and `authMiddleware.js:6` check `NODE_ENV === 'production' || NODE_ENV === 'staging'` (matching `cryptoService.js` and `otpService.js`).

---

## 3. MongoDB Atlas Founder-Side Verification Checklist

*(No Atlas access available from this workstation. Zero clusters/users/rules created or modified.)*

1. Confirm in **MongoDB Atlas** whether a cluster for MediFORM already exists (check region — target AWS `ap-southeast-1` Singapore).
2. Confirm a dedicated **least-privilege DB user** (`readWrite` on the intended database only) exists — separate for staging vs production.
3. Confirm **Network Access** allows Render's outbound IPs (avoid permanent `0.0.0.0/0` where possible).
4. Confirm TLS (`mongodb+srv://...`) and note whether automated backups are enabled (M0 Free has none; Flex has 1 daily snapshot; M10+ has continuous PITR).
5. Copy the connection string directly into Render's `MONGODB_URI` env var — **never paste into chat or Git**.
