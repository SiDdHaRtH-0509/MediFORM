# PHASE 11.3.1 — ORIGINAL RENDER SERVICE INVESTIGATION

**Date:** 30 December 2026  
**Target Service:** `mediform-backend` (`https://mediform-backend.onrender.com`)  
**Outcome:** **Outcome D — Provider Access Unavailable (`BLOCKED`)**

---

## 1. Live Edge Evidence

| Probe URL | HTTP Status | `x-render-routing` | `Server` | Interpretation |
|---|---|---|---|---|
| `https://mediform-backend.onrender.com/` | `404` | `no-server` | `cloudflare` | No active Render service attached to hostname |
| `https://mediform-backend.onrender.com/api/health` | `404` | `no-server` | `cloudflare` | Same (not an Express 404 — Render edge rejection) |
| `https://mediform-frontend-ochre.vercel.app/api/health` | `404` | `no-server` | `Vercel` (proxying Render) | Vercel rewrite reaches Render edge and receives `no-server` |

---

## 2. Repository & Git History Evidence

- `999e7d2` — *Initial commit: MediFORM full-stack application with deployment configs* (introduced `backend/render.yaml` defining `name: mediform-backend`).
- `deecfa9` — *Fix network connectivity error with resilient API URL resolution, Cloud API fallback, and Vercel/Netlify proxy rewrites* (wired `https://mediform-backend.onrender.com/api`).
- `f33c6b6` — *ci: add root vercel.json for automated Vercel monorepo deployment*.
- **No** later commit changed the backend hostname or removed `backend/render.yaml`.

---

## 3. Render Workspace Investigation (Blocked)

- `render` CLI: `NOT_INSTALLED`
- `~/.render`: `False`
- `RENDER_API_KEY`: `UNSET`
- **Cannot determine without founder dashboard access:**
  1. Whether `mediform-backend` still exists, is suspended, was deleted, or was renamed.
  2. Whether it belongs to a different Render workspace/account.
  3. Whether historical deploy logs or env-var errors caused a removal or failure.
  4. Whether the original service slug/URL can be restored in place.

---

## 4. Exact Founder-Side Verification Checklist (Render Dashboard)

*Do NOT paste API keys, database strings, or passwords into chat.*

1. Sign into **https://dashboard.render.com** (check **all** workspaces/accounts you own).
2. Search for `mediform-backend` (including **Suspended** and **Deleted** / **Events** views).
3. Record (non-secret info only):
   - Exists? (Yes / Suspended / Renamed / Deleted / Never existed)
   - Current URL (exact `*.onrender.com` hostname if renamed)
   - Connected repo & branch (expected: `SiDdHaRtH-0509/MediFORM`, `main`)
   - Region & plan (Free / Starter / Standard)
   - Latest deploy status & reason for failure/suspension (sanitized)
4. Do **not** delete the original service or create a replacement until you confirm what you see.
