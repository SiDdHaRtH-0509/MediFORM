# PHASE 11.3.2 — ATLAS CONFIGURATION REPORT

**Project:** MediFORM  
**Date:** 30 December 2026  
**Previous Milestone:** Phase 11.3.1E.2 (`SECURITY GATE PASSED — mongoose@9.14.2 / mongodb@7.10.1 / 0 prod vulns`)  
**Target:** Dedicated MongoDB Atlas project `mediform-staging`, AWS Singapore (`ap-southeast-1` / `AP_SOUTHEAST_1`), DB `mediform_staging`  
**Status:** **STOPPED AT ATLAS AUTHENTICATION & APPROVAL CHECKPOINT.** Zero Atlas projects, clusters, DB users, or IP rules created. Zero production DB impact. Zero Git stage/commit/push.

---

## 1. Pre-Flight Verification (`Verified` / `Locally tested`)

| Check | Result | Status |
|---|---|---|
| `mongoose` installed | `9.14.2` (`^9.14.2`, `engines.node >= 20.19.0`) | **Verified** |
| `mongodb` driver under Mongoose | `7.10.1` (`bson@7.4.0`) | **Verified** |
| `npm audit --omit=dev` | **`found 0 vulnerabilities` (exit `0`)** | **Verified** |
| `MONGODB_URI` mandatory in strict envs | `validateMongoDbUri()` rejects missing, placeholder, non-Mongo, & loopback URIs | **Locally tested** |
| Credential redaction in startup errors | Zero passwords/URIs echoed | **Locally tested** |
| Git staging index | `0` staged files | **Verified** |

---

## 2. Atlas Authentication Check (`Blocked`)

- `atlas` CLI: `NOT_INSTALLED` | `mongosh`: `NOT_INSTALLED`
- `~/.config/atlascli`: `False` | `~/.mongodb`: `False`
- `MONGODB_ATLAS_PUBLIC_KEY` / `MONGODB_ATLAS_PRIVATE_KEY` / `STAGING_MONGODB_URI`: all `UNSET`
- **Manual step:** Sign into **https://cloud.mongodb.com** directly (or install Atlas CLI and run `atlas auth login`). Never paste API keys, passwords, or connection strings into chat or Git.

---

## 3. Target Tier Evaluation — AWS Singapore (`AP_SOUTHEAST_1`) *(Public Estimates — Confirm Live in Atlas Calculator)*

| Tier | Est. Monthly Cost | Storage | Backups & Recovery | Monitoring / Networking | Suitability |
|---|---|---|---|---|---|
| **M0 Free** | **\$0/mo** | 512 MB, shared RAM, ~100 ops/s | **None** (manual `mongodump` only; auto-pauses after 30d idle) | Basic metrics; IP access list only (no PrivateLink/VPC peering) | Initial synthetic connection & smoke testing |
| **Atlas Flex** | **\$8–\$30/mo** *(hard-capped)* | Up to 5 GB, shared RAM/vCPU | 1 daily snapshot (**no PITR**) | Basic metrics; IP access list only | Small cloud staging & integration testing |
| **M10 Dedicated** | **~\$57–\$66/mo** *(+ snapshots)* | 2 GB RAM, 2 vCPU, 10–128 GB NVMe | Continuous cloud backups + PITR + restore drills | Full metrics, VPC peering / PrivateLink | Extensive staging & pre-pilot DR testing |

*Note: Tier availability in `AP_SOUTHEAST_1` must be confirmed directly inside the authenticated Atlas console before provisioning. No paid cluster created.*

---

## 4. Network Restriction Reality Check (Render Singapore)

- Render does **not** assign unshared static IPs on free/Hobby workspaces.
- **Options verified from Render docs:**
  1. **Shared regional outbound CIDRs:** Found in **Render Dashboard → Service → Connect → Outbound** — allowlist those exact CIDRs in Atlas Network Access (no permanent `0.0.0.0/0`).
  2. **Render Dedicated IPs (Pro workspace or higher):** 3 static IPv4 addresses (1 per AZ) per region.
  3. **Outbound proxy add-on:** QuotaGuard Static IP or Fixie for fixed IPs on lower plans.
- Any temporary setup IP rule must carry an expiry date in Atlas Network Access.
