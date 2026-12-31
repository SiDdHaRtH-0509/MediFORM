# PHASE 11.3.1 — FRONTEND–BACKEND INTEGRATION AUDIT

**Date:** 30 December 2026  
**Existing Live Frontend:** `https://mediform-frontend-ochre.vercel.app/` (preserved untouched)

---

## 1. Live vs. Local Code Comparison

| Behavior | Live Deployed Bundle (`AppEntry-d704a1a9...js`) | Local Repository (`frontend/src/services/api.js` + `App.js`) |
|---|---|---|
| API target hostname | Rewrites `/api/*` → `https://mediform-backend.onrender.com/api/:path*` (`404 no-server`) | Respects `EXPO_PUBLIC_API_URL`; blocks prod `CLOUD_API_FALLBACK` when `EXPO_PUBLIC_APP_ENV === 'staging'` or `EXPO_PUBLIC_API_URL` is set |
| Offline mock fallback on network failure | **RISK — active** (`NETWORK_UNAVAILABLE` count = `0` in live bundle) | **FIXED locally** — fails closed with `NETWORK_UNAVAILABLE`, `operationState: 'FAILED'`, explicit `"This operation was NOT saved"` message; mock only if `NODE_ENV !== 'production' && EXPO_PUBLIC_ALLOW_OFFLINE_DEMO === 'true'` |
| Staging environment indicator | **Absent** (`MEDIFORM STAGING` count = `0`) | **Present** — amber `MEDIFORM STAGING — SYNTHETIC DATA ONLY` banner when `EXPO_PUBLIC_APP_ENV === 'staging'` |
| False transfer success when backend down | **Possible on old live bundle** | **Prevented locally** — throws `NETWORK_UNAVAILABLE`; never marks unsaved transfer succeeded |
| HTML security headers | `HSTS` only; missing `CSP`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy` | Not yet added to `vercel.json` / `frontend/vercel.json` |

---

## 2. Required Frontend Corrections (For Next Authorized Deployment Phase)

1. Deploy the verified local frontend build (Phases 10–11.2B) to the **existing** Vercel project once the backend URL is recovered or replaced.
2. Add `CSP`, `X-Frame-Options`, `X-Content-Type-Options`, and `Referrer-Policy` headers in Vercel configuration.
3. Configure `EXPO_PUBLIC_APP_ENV=staging` and `EXPO_PUBLIC_API_URL` strictly on staging/preview environments (never pointing at production).
4. **No live frontend redeploy was performed in Phase 11.3.1.**
