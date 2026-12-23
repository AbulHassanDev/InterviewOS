# InterviewOS Firestore Security Specification

## 1. Core Data Invariants
1. **Default Deny**: All paths not explicitly matched deny read and write access.
2. **Strict Ownership Isolation**: Every candidate-owned document (`/users/{userId}/...`) requires `request.auth.uid == userId` (or verified Admin). No blanket `isSignedIn()` reads on PII, resumes, job targets, sessions, transcripts, or feedback.
3. **No Self-Assigned Privileges**: Users cannot set `role: 'admin'` or `plan: 'pro'|'team'` during creation or update. Admin access requires `email_verified == true` for `j3446885@gmail.com` or an entry in `/admins/{uid}`.
4. **Immutable Provenance & Audit**: `createdAt`, `userId`, `originalText` on turns, JD snapshots (`jdVersions`), `consentRecords`, `usageEvents`, and `auditEvents` cannot be mutated after creation.
5. **Terminal State Locking**: Once a `PracticeSession` reaches `COMPLETED`, only `feedbackStatus`, `selfAssessmentNote`, `selfAssessmentScore`, `overallScore`, and `updatedAt` may change.
6. **Temporal & Schema Integrity**: Every create/update validates server timestamps (`request.time`), allowed keys (`hasOnly`), bounded string/array sizes, and safe ID regex (`^[a-zA-Z0-9_\-]+$`).

## 2. Adversarial Test Vectors ("Dirty Dozen")
1. **Shadow Field Injection**: Creating a `UserProfile` with extra `isVerifiedAdmin: true` -> rejected by `hasOnly`.
2. **Role Escalation on Signup**: Creating `/users/{uid}` with `role: 'admin'` -> rejected by `incoming().role == 'candidate'`.
3. **Plan Spoofing on Update**: Updating `/users/{uid}` to change `plan` from `free` to `pro` -> rejected by `incoming().plan == existing().plan`.
4. **Email Spoofing**: Token email matches admin email while `email_verified == false` -> rejected by `isVerified()`.
5. **Cross-Tenant IDOR Read**: User A calling `get` on `/users/{userB}/resumes/{r}` -> rejected by `isOwner(userId)`.
6. **Blanket List Scraping**: User A listing `/questions` without `where('status', '==', 'published')` -> rejected by `existing().status == 'published'`.
7. **Original Transcript Tampering**: Updating `originalText` on `/sessions/{s}/turns/{t}` -> rejected by `incoming().originalText == existing().originalText`.
8. **ID Poisoning**: Document ID > 128 chars or containing spaces/slashes -> rejected by `isValidId()`.
9. **Oversized Resume Payload**: `rawText` > 25,000 chars or `sizeBytes` > 10MB -> rejected by `isValidResume()`.
10. **Forged Client Timestamp**: Submitting `createdAt` in the past or future -> rejected by `incoming().createdAt == request.time`.
11. **Mutating Audit Trail**: Calling `update` or `delete` on `/auditEvents/{id}` -> rejected by `allow update, delete: if false`.
12. **Orphaned Sub-resource Write**: Creating a `PrepPlanItem` or `SessionTurn` pointing to a nonexistent parent -> rejected by `exists(...)`.

## 3. Red Team Delta Report
- Verified `isValid[Entity]()` wraps both `create` and `update` on every collection.
- Verified `existing()` / `diff()` are never called inside validation helpers.
- Verified all `allow list` rules explicitly evaluate ownership or `status == 'published'` without client delegation.
- Verified `email_verified == true` gates every write operation and admin check.
- Hardened `/users/{userId}` `create` to require `audioRetentionOptIn == false`, `modelTrainingOptIn == false`, and zeroed usage counters.
- Hardened `/users/{userId}` `update` so owners can only monotonically increase usage counters within bounded per-write deltas.
- Hardened `/sessions/{sessionId}` `create` so `live_coach` requires `consentConfirmed == true` and `audioStorageEnabled == true` requires explicit profile opt-in.
- Hardened `/usageEvents/{eventId}` to require `quantity > 0` and disallowed owner deletion so quota records remain immutable.
- Hardened `/auditEvents/{eventId}` `action` and `resourceType` formats.

## 4. Required Firestore Emulator Tests Before Public Release
1. **Cross-tenant isolation**: User A denied `get`, `list`, `create`, `update`, `delete` under `/users/{userB}/...`.
2. **Self-assigned privileges & credit tampering**: Deny signup with `role: 'admin'`, `plan != 'free'`, `audioRetentionOptIn: true`, `modelTrainingOptIn: true`, or non-zero usage counters; deny owner counter decrements or spikes > +100 (+240 speech minutes).
3. **Consent gates**: Deny `live_coach` session with `consentConfirmed: false`; deny `audioStorageEnabled: true` when profile `audioRetentionOptIn == false`.
4. **Immutable transcripts & audit ledger**: Deny updates to turn `originalText`, feedback scores, `jdVersions`, `consentRecords`, `usageEvents`, and `auditEvents`; deny owner deletion of `usageEvents`, `consentRecords`, and `auditEvents`; deny `usageEvents.quantity <= 0`.
5. **Unverified & malformed payloads**: Deny unverified admin-email tokens on all writes/admin reads; deny shadow fields and invalid doc IDs; enforce `status == 'published'` on non-admin `/questions` list.
6. **Terminal state lock**: Deny reopening a `COMPLETED` session or modifying its `mode`, `turnCount`, or `durationSeconds`.

