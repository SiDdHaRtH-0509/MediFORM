# PHASE 11.3.2 — INDEX AND QUERY REVIEW

**Date:** 30 December 2026  
**Status:** **Verified** (read-only inspection; zero unapproved schema edits).

## Existing Indexes Confirmed
- `Transfer.js`: `pid`, `referralId`, `issuerUserId`, `recipientUserIds`, `isCurrent`, `submittedAt`; compounds `{ pid: 1, isCurrent: 1 }`, `{ issuerUserId: 1, isCurrent: 1 }`, `{ issuerUserId: 1, submittedAt: -1 }`, `{ recipientUserIds: 1, submittedAt: -1 }`, `{ submittedAt: -1 }`.
- `Referral.js`: `referralId` (unique), `patientId`, `sourceScreeningId`, `sourceScreeningRef`, `referringDoctorId`, `receivingDoctorId`, `priority`, `status`; compounds `{ sourceScreeningRef: 1, status: 1 }`, `{ patientId: 1, status: 1 }`, `{ receivingDoctorId: 1, status: 1 }`, `{ receivingHospital: 1, status: 1 }`.
- `User.js`: `email`/`username` (unique/indexed), `verificationStatus`, `isInstitutionalVerifier`, `accountStatus`.
- `SchedulerLease.js`: `leaseName` (unique), `leaseUntil`, `nextEligibleAt`.

## Confirmed Missing Indexes (Recommended Pre-Pilot After Staging `explain()`)
| Model | Proposed Index | Query Pattern Supported |
|---|---|---|
| `Transfer.js` | `{ fh: 1, submittedAt: -1 }`, `{ th: 1, submittedAt: -1 }` | Origin/destination hospital transfer lists & 48h window sorting |
| `Referral.js` | `{ referringHospital: 1, status: 1 }` | Originating hospital referral dashboards |
| `User.js` | `{ hospitalName: 1, role: 1, verificationStatus: 1 }` | Hospital doctor directory & verification queues |
