# PHASE 11.3.1E.1 — DEPENDENCY SECURITY ASSESSMENT

**Date:** 30 December 2026  
**Baseline:** Verified from Phase 11.3.1E `npm audit --omit=dev --json` and `npm audit --json` (unchanged; zero edits in 11.3.1E.1)

---

## 1. Current Production Vulnerabilities (`mongoose@8.24.15` → `mongodb@6.20.0`)

| Advisory | Severity | Range | Fixed In | MediFORM Status |
|---|---|---|---|---|
| `GHSA-qmhq-mh7j-xr7c` (`1252398`) | **Critical** | `>=3.3.3 <7.8.0` | `mongodb >= 7.8.0` (`mongoose@9.14.2`) | Unresolved in 8.x; reachable via `mongodb+srv://` |
| `GHSA-77w5-j825-v4qm` (`1252400`) | **High** | `>=6.11.0 <6.22.0` | `mongodb >= 6.22.0` (`mongoose@9.14.2`) | Unresolved in 8.x (`~6.20.0` pin) |
| `GHSA-c5cf-gf4q-92vj` (`1252655`) | **Moderate** (`6.5`) | `>=6.7.0 <7.9.0` | `mongodb >= 7.9.0` (`mongoose@9.14.2`) | Not reachable (no OIDC) |

## 2. Expected Post-Migration Security Baseline (`mongoose@9.14.2` → `mongodb@~7.10`)

- **`npm audit --omit=dev`:** Expected to drop from **`2` critical** (`mongodb`, `mongoose`) → **`0` vulnerabilities** (`0` critical, `0` high, `0` moderate, `0` low). *(Must be verified live after `npm install` in Phase 11.3.1E.2 — do not assume prior to execution.)*
- **Dev-only advisories (optional separate task):** `mongodb-memory-server@10.4.3` (`mongodb@6.22.0` → `12.1.0`) and `jest@29.7.0` (`glob`/`minimatch` moderate chain → `jest@30.5.2`). Because `index.js` now lazy-requires `mongodb-memory-server`, these are **not** loaded in production.
