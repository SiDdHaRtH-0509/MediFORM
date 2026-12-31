# PHASE 11.3.1C — DEPENDENCY SECURITY AUDIT

**Date:** 30 December 2026  
**Command Executed:** Read-only `cd backend; npm audit --json` (**NO** `npm audit fix --force`, zero package edits)  
**Local Audit Total:** **`10` vulnerabilities (`5` critical, `2` high, `3` moderate, `0` low)**  
*(Note: Render reported `12` vulnerabilities from a clean remote `npm install` resolving slightly different transitive tree versions vs. the local lockfile — verify final count after an approved lockfile update.)*

---

## 1. Vulnerability Inventory (`backend/`)

| Package | Direct / Dev / Transitive | Severity | Affected Range | Advisory Summary | Fix Available | Breaking? |
|---|---|---|---|---|---|---|
| `mongoose` | **Direct (`dependencies`)** | **Critical** | `5.7.6 - 9.11.4` | Multiple 8.x issues (`sanitizeFilter` bypass CWE-943, prototype pollution CWE-1321, `sanitizeProjection` bypass CWE-200, discriminator casting) + pulls vulnerable `mongodb` | Yes (`8.24.14+` within 8.x) | **No** (patch/minor) |
| `mongodb` | Transitive (`mongoose` & `mongodb-memory-server`) | **Critical** | `3.3.3 - 7.9.0-dev` | SRV validation redirect (CWE-180, critical), timeout reply leak (CWE-226, high), OIDC env confusion (CWE-923, moderate) | Via `mongoose` + `mongodb-memory-server` 12.1.0 | **Major** for `mongodb-memory-server` |
| `mongodb-memory-server` | **Direct (`devDependencies`)** | **Critical** | `6.3.3 - 10.4.3` | Pulls vulnerable `mongodb-memory-server-core` / `mongodb` | `12.1.0` | **Yes (SemVer major)** — dev/test only! |
| `mongodb-memory-server-core` | Transitive (`devDependencies`) | **Critical** | `6.3.3 - 10.4.3` | Pulls vulnerable `mongodb` | Via `12.1.0` | **Yes (SemVer major)** — dev/test only! |
| `cross-spawn` | Transitive | **Critical** | `7.0.0 - 7.1.0` | Windows command/arg injection (CWE-78, CWE-88) | Yes | **No** |
| `body-parser` | Transitive (`express`) | **High** | `<1.20.9` | DoS via trailing bytes after compressed body (CWE-248) | Yes | **No** |
| `follow-redirects` | Transitive | **High** | `1.16.0 - 1.16.1` | Cross-realm `sensitiveHeaders` discarded (CWE-201) | Yes | **No** |
| `nodemailer` | **Direct (`dependencies`)** | **Moderate** | `3.0.0 - 10.1.3` | `addressparser` edge-case recipient spoofing (CWE-20, CWE-436) | Yes (`>=10.1.4`) | **No** (patch) |
| `qs` | Transitive (`express`) | **Moderate** | `6.7.0 - 6.16.0` | `qs.stringify` uncaught `TypeError` DoS (CWE-248) | Yes | **No** |
| `semver` | Transitive | **Moderate** | `6.0.0 - 6.3.1 \|\| 7.0.0 - 7.8.5` | ReDoS in range parsing (CWE-400) | Yes | **No** |

---

## 2. Minimal Compatibility-Aware Remediation Plan (For Approved Implementation)

1. **Non-breaking upgrades first** (re-run full `npm test` after each):
   - Upgrade `mongoose` within `^8.24.14` (fixes all 7 Mongoose advisories without jumping to 9.x).
   - Upgrade `nodemailer` to `^10.1.4` (fixes all 3 `addressparser` advisories).
   - Run targeted lockfile refresh (`npm audit fix` — **never** `--force`) to patch `body-parser`, `cross-spawn`, `follow-redirects`, `qs`, and `semver`.
2. **Isolate `mongodb-memory-server` from production runtime:**
   - Move `require('mongodb-memory-server')` inside `startInMemoryDatabase()` in `backend/index.js` so production omits it completely.
   - Upgrade `mongodb-memory-server` to `^12.1.0` in a separate test-only commit after checking Jest compatibility.
3. **Never run `npm audit fix --force`** — doing so risks uncontrolled major bumps to `mongoose` / `express` / test harnesses.
