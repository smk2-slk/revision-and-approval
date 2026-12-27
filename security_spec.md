# Security Specification — SMK2 Revision & Approval Portal

## 1. Data Invariants
1. **Identity & Role Integrity**: Users may only create their own `users/{uid}` document with default role only when authorized by the bootstrapped admin email or existing role assignment. Users cannot escalate their own `role` field on update.
2. **State Machine Integrity**: All 97 elements (`SMK2-01` .. `SMK2-97`) follow the fixed 6-state enum:
   - `DRAFT_ATTACHMENT`
   - `PENDING_PJK2_REVIEW`
   - `REVISION_REQUIRED_PJK2`
   - `PENDING_PH_REVIEW`
   - `REVISION_REQUIRED_PH`
   - `APPROVED_FINAL`
3. **Role-Gated Transitions**:
   - Only `ADMIN` can edit attachment metadata and upload initial/revised `.docx` files (`DRAFT_ATTACHMENT`/`REVISION_REQUIRED_PJK2` -> `PENDING_PJK2_REVIEW`, or `REVISION_REQUIRED_PH` -> `PENDING_PH_REVIEW`).
   - Only `PJK2` can transition `PENDING_PJK2_REVIEW` -> `REVISION_REQUIRED_PJK2` or `PENDING_PH_REVIEW`.
   - Only `PLANT_HEAD` can transition `PENDING_PH_REVIEW` -> `REVISION_REQUIRED_PH` or `APPROVED_FINAL`.
4. **Terminal State Lock**: Once `status == 'APPROVED_FINAL'` and `locked == true`, non-admin mutations are strictly denied.
5. **Immutable Audit Trail**: Documents in `auditLogs` and `elements/{elementId}/revisions` are append-only (`allow update, delete: if false;`).
6. **PII Isolation**: `users/{uid}` stores `email` and is readable strictly by the owning user or an `ADMIN`.
7. **Server Timestamp Integrity**: `createdAt`, `updatedAt`, `uploadedAt`, and `timestamp` must equal `request.time`.
8. **Size & Type Bounds**: Every string and array is strictly bounded to prevent resource exhaustion and shadow-field injection.

## 2. Dirty Dozen Adversarial Payloads
1. **Privilege Escalation**: Non-admin user updates `users/{uid}` with `{ "role": "ADMIN" }` -> `PERMISSION_DENIED`.
2. **Shadow Field Injection**: Create `elements/SMK2-01` with extra field `{ "isBypassed": true }` -> `PERMISSION_DENIED`.
3. **State Shortcutting**: Admin sets `status: "APPROVED_FINAL"` directly from `DRAFT_ATTACHMENT` -> `PERMISSION_DENIED`.
4. **Cross-Role Approval**: PJK2 attempts `ACC by PH` transition on `PENDING_PH_REVIEW` -> `PERMISSION_DENIED`.
5. **Terminal State Tampering**: PJK2 or Plant Head updates a locked `APPROVED_FINAL` document -> `PERMISSION_DENIED`.
6. **Audit Log Deletion**: Authenticated user tries to `delete` `/auditLogs/{logId}` -> `PERMISSION_DENIED`.
7. **Revision History Rewriting**: Authenticated user tries to `update` `/elements/SMK2-01/revisions/rev_1` -> `PERMISSION_DENIED`.
8. **ID Poisoning**: Create element with 200-char ID or invalid characters -> `PERMISSION_DENIED`.
9. **Spoofed Email Admin**: Unverified token (`email_verified: false`) matching admin email -> `PERMISSION_DENIED`.
10. **PII Scraping**: Non-admin requests `get` on another user's `/users/{otherUid}` -> `PERMISSION_DENIED`.
11. **Value Poisoning**: Update `attachmentSummary` with a boolean or >4000-char string -> `PERMISSION_DENIED`.
12. **Client Timestamp Forgery**: Create audit log with backdated client timestamp `timestamp != request.time` -> `PERMISSION_DENIED`.
