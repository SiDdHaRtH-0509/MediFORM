# MediFORM — Phase 11.1 Clinical Governance & RBAC Register

**Date:** 2026-12-30 | **Software tests do NOT constitute clinical approval.**

## 1. NEWS2 / CDS Clinician Review Package
| Area | Technical Status | Code Location | Required Sign-Off |
|---|---|---|---|
| Temperature °F→°C (`(F-32)*5/9`) | **TECHNICALLY VERIFIED** | `backend/services/cdsService.js`, `frontend/src/utils/clinicalDecisionSupport.js` | **CLINICAL REVIEW REQUIRED** |
| Air vs Supplemental O₂ (`+2`) | **TECHNICALLY VERIFIED** (calculator) | `cdsService.js`, `clinicalDecisionSupport.js` | **CLINICAL REVIEW REQUIRED** + add UI toggle in `VitalsSection.jsx` |
| SpO₂ Scale 2 (hypercapnic RF) | **TECHNICALLY VERIFIED** (calculator) | `cdsService.js`, `clinicalDecisionSupport.js` | **CLINICAL REVIEW REQUIRED** + add UI toggle in `VitalsSection.jsx` |
| Empty/missing vitals → `INCOMPLETE` | **TECHNICALLY VERIFIED** | `cdsService.js`, `Screening.js` | **CLINICAL REVIEW REQUIRED** |
| Whole-word allergy matching (`"ace"` ↛ `"Paracetamol"`) | **TECHNICALLY VERIFIED** | `cdsService.js`, `clinicalDecisionSupport.js` | **CLINICAL REVIEW REQUIRED** (full drug-interaction DB absent) |
| Pediatric scoring (**PEWS**) | **NOT IMPLEMENTED** | N/A (`age: 0` allowed on transfers, adult NEWS2 fields only) | **CLINICAL & INSTITUTIONAL DECISION REQUIRED** |

## 2. RBAC Status
| Role | Schema Support | Auth / Authz Rules | Status |
|---|---|---|---|
| `doctor` | Yes | Scoped by hospital, authorship, assignment, consent | **TECHNICALLY VERIFIED** |
| `patient` | Yes (DB only; public reg blocked `400`) | Exact `pid` self-access, consent grant/revoke | **TECHNICALLY VERIFIED** |
| `isInstitutionalVerifier` | Yes (flag on `doctor`) | Anti-self-verification, document privacy | **TECHNICALLY VERIFIED** |
| `nurse` | **No** (`400 INVALID_ROLE`) | Not defined | **INSTITUTIONAL DECISION REQUIRED / NOT IMPLEMENTED** |
| `hospital_admin` | **No** (`400 INVALID_ROLE`) | Not defined | **INSTITUTIONAL DECISION REQUIRED / NOT IMPLEMENTED** |
| `system_operator` | **No** | `/api/health` is zero-PHI public | **INSTITUTIONAL DECISION REQUIRED / NOT IMPLEMENTED** |
