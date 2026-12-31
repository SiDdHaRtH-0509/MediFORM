# PHASE 11.3 — VERIFIED VS. PROPOSED ARCHITECTURE

**Date:** 30 December 2026  
**Note:** Diagrams strictly separate **verified live**, **unverified / broken**, and **missing** components.

---

## 1. Verified Current Live Architecture (As Observed 30 Dec 2026)

```mermaid
flowchart TD
    User["Clinician / Patient Browser"] -->|"HTTPS 200 OK (bom1 edge, HSTS, old bundle)"| Vercel["Vercel Frontend (VERIFIED LIVE - OUTDATED)\nmediform-frontend-ochre.vercel.app\nAppEntry-d704a1a9...js"]
    Vercel -->|"Rewrite /api/* -> 404 X-Render-Routing: no-server"| Render["Render Backend (BROKEN / NO SERVER)\nmediform-backend.onrender.com"]
    Render -.->|"NOT VERIFIED (no backend running)"| Atlas["MongoDB Atlas (NOT VERIFIED)"]
    Render -.->|"NOT VERIFIED"| SMTP["SMTP Provider (NOT VERIFIED)"]
    Vercel -.->|"Old bundle omits NETWORK_UNAVAILABLE guard"| Fallback["Client-Side Offline Mock Fallback (RISK)"]
    Render -.->|"NOT IMPLEMENTED"| SMS["Carrier SMS / Twilio (NOT IMPLEMENTED)"]
    Render -.->|"NOT IMPLEMENTED"| Storage["Encrypted Object Storage (MISSING)"]
    Render -.->|"NOT IMPLEMENTED"| APM["APM / Error Monitoring (MISSING)"]
    GitHub["GitHub Repo (VERIFIED)\nSiDdHaRtH-0509/MediFORM\nmain @ 63725af"] -.->|"No .github/workflows CI/CD"| Vercel
```

### Live Communication Paths Verified
- `Browser → Vercel (mediform-frontend-ochre.vercel.app)`: **`200 OK`**, `X-Vercel-Cache: HIT`, `HSTS` present; missing `CSP`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`.
- `Vercel → Render (/api/health)`: **`404`**, `X-Render-Routing: no-server`, `Cf-Ray: ...-BOM`.
- `Direct → Render (/api/health, /health, /ready)`: **`404`**, `X-Render-Routing: no-server`, `CF-RAY: ...-DEL`.
- `Public DNS mediform.health`: Resolves to `64.29.17.65`, `64.29.17.1` (ownership **not verified**).

---

## 2. Proposed Target Architecture (Preserving Existing Vercel Frontend)

```mermaid
flowchart TD
    Clinician["Clinicians / Patients"] --> ProdFE["Existing Vercel Frontend Project\n(Production Branch: Updated Build + Security Headers)"]
    Tester["Synthetic QA"] --> StgFE["Vercel Preview / Staging Env\n(EXPO_PUBLIC_APP_ENV=staging -> MEDIFORM STAGING Banner)"]

    ProdFE -->|"HTTPS /api/* (Strict CORS + HSTS)"| ProdBE["Render Production Web Service\n(Singapore, 2x Standard, /ready)"]
    StgFE -->|"HTTPS /api/* (Strict CORS + HSTS)"| StgBE["Render Staging Web Service\n(Singapore, 2x Starter, /ready)"]

    ProdBE --> ProdDB["MongoDB Atlas Production\n(AWS ap-southeast-1, M10+, PITR Backups)"]
    StgBE --> StgDB["MongoDB Atlas Staging\n(AWS ap-southeast-1, M0 or Flex, Synthetic Only)"]

    ProdBE --> ProdSMTP["Production Transactional Email"]
    StgBE --> StgSMTP["Dedicated Staging SMTP Sandbox\n(Mailtrap / Brevo)"]

    ProdBE --> ObjStore["Encrypted Object Storage\n(R2 / S3, Signed URLs — Required Pre-Pilot)"]
    ProdBE --> Obs["Error Tracking & Uptime Alerts"]
```

### Key Preservation Principle
- **Reuse** the existing Vercel frontend project (`mediform-frontend-ochre.vercel.app`) instead of creating a duplicate project.
- **Keep** the MongoDB-backed `SchedulerLease` + `fencingToken` + `assertLeaseHeld()` in-process scheduler until cloud load tests justify a separate worker.
- **Separate** staging and production completely at DB, secret, email, and API-origin levels.
