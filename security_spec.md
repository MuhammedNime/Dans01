# Security Specification — MathShorts Studio Firestore

## 1. Data Invariants
1. **Strict Ownership & Email Verification**: Every document under `/users/{userId}` and its subcollections (`projects`, `media`, `settings`) is readable and writable ONLY by the authenticated user whose `request.auth.uid == userId` and `request.auth.token.email_verified == true`.
2. **PII Isolation**: User email (`users/{userId}.email`) is restricted solely to `isVerifiedOwner(userId)` on `get` and never exposed via `list` or public reads.
3. **Master Gate Relational Integrity**: A `ProjectMediaAsset` under `/users/{userId}/projects/{projectId}/media/{mediaId}` cannot be created or updated unless the parent `/users/{userId}/projects/{projectId}` exists and its `ownerId == request.auth.uid`.
4. **Immutability & Server Timestamps**: `uid`, `ownerId`, `id`, `projectId`, and `createdAt` are immutable once created. `createdAt` must equal `request.time` on create; `updatedAt` must equal `request.time` on create and update.
5. **Bounded Arrays & Payloads**: All strings have explicit `.size()` bounds; `slides` array is strictly `list` with `size() >= 1 && size() <= 80` and map element type check; `dataBase64` in media assets is bounded to `750000` chars so no doc exceeds Firestore's 1MB limit.

## 2. Dirty Dozen Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated read/write** on `/users/uid1/projects/p1`.
2. **Unverified email token** (`email_verified: false`) writing `/users/uid1`.
3. **Cross-user read (`get`)** of `/users/victimUid` (email PII leak attempt) by `attackerUid`.
4. **Cross-user `list`** on `/users/victimUid/projects` by `attackerUid`.
5. **Identity spoofing**: `attackerUid` creating `/users/attackerUid/projects/p1` with `ownerId: "victimUid"`.
6. **Shadow / ghost field injection**: creating a `SavedMathProject` with extra key `{ isAdmin: true }`.
7. **ID poisoning**: creating `/users/uid1/projects/invalid$id!with@chars` or >128 char document ID.
8. **Missing required fields**: creating `SavedMathProject` without `slides` or `brand`.
9. **Array type/size poisoning**: creating `SavedMathProject` with `slides: []` or 81 slides or `slides: ["not_a_map"]`.
10. **Client-forged timestamps**: creating a project with backdated `createdAt` (`!= request.time`), or mutating `createdAt` on update.
11. **Immutable ownerId mutation**: updating `SavedMathProject` to change `ownerId` or `id`.
12. **Orphaned media asset**: creating `/users/uid1/projects/nonexistent/media/m1` where the parent project does not exist.
