# PHASE 11.3.1E — DEPENDENCY REMEDIATION REPORT

**Date:** 30 December 2026  
**Remediation Decision:** **NO unsafe override or unapproved major upgrade applied.** Documented blocker + controlled Mongoose 9 migration path prepared.

---

## 1. Actions Taken vs. Explicitly Avoided

- **Verified** `mongoose@8.24.15` is already the latest `8.x` release and `nodemailer@10.6.11` is already patched.
- **Avoided** `npm audit fix --force` (prohibited; would jump `mongoose` to `9.14.2` and `jest` to `30.5.2` unreviewed).
- **Avoided** forcing `mongodb@7.10.1` into `mongoose@8.24.15` via `overrides` (incompatible major driver jump).
- **Zero** package or lockfile mutations performed in Phase 11.3.1E.

---

## 2. Before / After Audit Comparison

| Audit Scope | Baseline (Start of 11.3.1E) | Current (End of 11.3.1E) | Delta |
|---|---|---|---|
| **Production (`npm audit --omit=dev`)** | `2` critical, `0` high, `0` moderate, `0` low (`total: 2`) | `2` critical, `0` high, `0` moderate, `0` low (`total: 2`) | Unchanged (no safe 8.x patch exists) |
| **Full (`npm audit`, incl. dev)** | `4` critical, `0` high, `19` moderate, `0` low (`total: 23`) | `4` critical, `0` high, `19` moderate, `0` low (`total: 23`) | Unchanged (`jest@29` + `mongodb-memory-server@10`) |

---

## 3. Interim Mitigations (If Staging Proceeds Under Approved Exception)

1. **Mitigate `GHSA-qmhq-mh7j-xr7c` (Critical, SRV redirect):** Use the **standard non-SRV `mongodb://` replica-set seedlist URI** with `tls=true` (available in Atlas Connect → Drivers → "Standard connection string") instead of `mongodb+srv://`, eliminating SRV DNS lookup entirely.
2. **Mitigate `GHSA-77w5-j825-v4qm` (High, timeout reply exposure):** Dedicated single-tenant staging DB, TLS enforced, synthetic data only; prioritize Mongoose 9 upgrade before real hospital/PHI pilot.
3. **Mitigate `GHSA-c5cf-gf4q-92vj` (Moderate, OIDC):** Confirm `MONGODB-OIDC` auth mechanism is never configured.

---

## 4. Recommended Future Major Upgrade Branch (Dedicated Migration Task)

| Package | Current | Target | Key Migration Risks to Test |
|---|---|---|---|
| `mongoose` | `^8.24.15` | `^9.14.2` | Schema/query option removals, hook signature changes, `strictQuery`, `ObjectId` behavior, full `19/19` suite + `SchedulerLease` atomic ops + `Transfer`/`Referral` aggregation tests |
| `mongodb-memory-server` *(dev only)* | `^10.1.4` | `^12.1.0` | Binary download compatibility, Jest startup timeouts, Windows CI behavior |
| `jest` *(dev only)* | `^29.7.0` | `^30.5.2` | Resolver/snapshot/fake-timer breaking changes (clears the 19 dev-only moderate `glob`/`minimatch` items) |
