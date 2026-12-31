# PHASE 11.3.1E.1 — MIGRATION DECISION

**Date:** 30 December 2026

---

## 1. Option Comparison

| Criterion | Option A — Direct Controlled Migration | **Option B — Incremental Prep → Migration (RECOMMENDED)** | Option C — Migration Blocked |
|---|---|---|---|
| **Security benefit** | Resolves all 3 production advisories | Resolves all 3 production advisories | Leaves critical SRV advisory unresolved |
| **Breaking-change exposure** | Low (only 1 breaking hook found) | Very low (isolate code prep from dependency bump) | N/A |
| **Implementation effort** | Small (~1 hour) | Small (~1–2 hours, 2 clean steps) | Ongoing manual mitigations |
| **Regression risk** | Low–Medium | **Lowest** (verify code prep on 8.x first, then flip to 9.x) | Operational risk on `mongodb+srv://` |
| **Rollback complexity** | Revert package + `User.js` | Single-step lockfile revert cleanly separated | N/A |
| **Production compatibility** | Node `24.21.0` satisfies `>=20.19.0` | Same | Requires non-SRV URI workaround |

---

## 2. Recommended Execution Sequence (Phase 11.3.1E.2)

1. **Prep step (still on Mongoose 8.24.15):**
   - Refactor `backend/models/User.js:150` `pre('save')` to drop `next()`.
   - Replace `{ new: true }` with `{ returnDocument: 'after' }` in `schedulerLeaseService.js` (3), `subscriptionController.js` (2), `runDemoScenario.js` (1).
   - Add `"engines": { "node": ">=20.19.0" }` to `backend/package.json`.
   - Add targeted tests: numeric `isValidObjectId(123)` rejected, `User.pre('save')` hashing + error throw, `SchedulerLease` `returnDocument: 'after'` + `fencingToken`.
2. **Migration step:**
   - Install `mongoose@9.14.2` (no `--force`, no driver override).
   - Re-run `npm audit --omit=dev` (verify `0` vulnerabilities).
   - Re-run full `npm test -- --runInBand --testTimeout=15000` (`19/19` suites) + **2-OS-process `SchedulerLease` failover test** (`phase11_2a_proc_test.js`).
3. **Rollback plan:** Restore `backend/package.json` + `backend/package-lock.json` to `mongoose@^8.24.15` and run `npm ci` (code prep in Step 1 is 100% compatible with both 8.x and 9.x!).

---

## 3. Git Status Note

`main` @ `63725af`, `34` modified tracked files, **`0` staged files**. No package, code, or cloud changes were made in Phase 11.3.1E.1.

---

## 4. Final Verdict

### **`MONGOOSE 9 MIGRATION APPROVED WITH REQUIRED PREPARATION`**

**Recommended next milestone:** **Phase 11.3.1E.2 — Controlled Migration and Security Verification** *(awaiting explicit founder approval to begin edits & install `mongoose@9.14.2`).*
