# Security Specification — AI Ecosystem Shared Identity & Integration

## 1. Data Invariants
1. **Owner-Only PII Isolation**: `/users/{userId}/private/profile` contains `email` and is readable/writable solely by `request.auth.uid == userId && request.auth.token.email_verified == true`.
2. **Consent Gate (Opt-In Only)**: A `shared_packets` document can only be created when `/users/{userId}/consents/{sourceApp}_to_{targetApp}` exists AND has `enabled == true`.
3. **ATHLETIX AI Coach Isolation**: `targetApp` can never be `'athletix'`. Packets originating from `'athletix'` must strictly have `packetType` equal to `'athletix_performance_report'` or `'athletix_training_report'`.
4. **Terminal State Locking**: Once a `shared_packets` document reaches `status` of `'accepted'`, `'rejected'`, or `'revoked'`, no further updates are permitted.
5. **Immutable Audit Trail**: `/users/{userId}/audit_logs/{logId}` is append-only; `update` and `delete` are permanently denied.
6. **Temporal & Identity Integrity**: `ownerId == request.auth.uid`, `createdAt == request.time` on create, `updatedAt == request.time` on update, and `ownerId`/`createdAt`/`sourceApp`/`targetApp` remain immutable.
7. **Strict Keys & Size Bounds**: Every document enforces `hasAll` + `hasOnly`, regex-validated IDs (`^[a-zA-Z0-9_\-]+$`, max 128 chars), strict string lengths, and bounded `citations` array (`<= 50` items).

## 2. The "Dirty Dozen" Attack Payloads (All MUST fail with `PERMISSION_DENIED`)
1. **Cross-User Profile Read**: User B attempts `get` on `/users/userA/private/profile`.
2. **Unverified Email Write**: User A with `email_verified: false` attempts to write `/users/userA/private/profile`.
3. **Shadow Field Injection on Profile**: Creating profile with extra ghost key `{ isAdmin: true }`.
4. **Invalid Flow ID Poisoning**: Creating consent at `/users/userA/consents/nexus_to_athletix_control`.
5. **Consent Bypass Send**: Creating a `nexus -> forge` packet while `consents/nexus_to_forge.enabled == false`.
6. **ATHLETIX Control Injection**: Creating a packet with `targetApp: "athletix"` or invalid `sourceApp: "nexus"` claiming `athletix_performance_report`.
7. **Identity Spoofing on Packet**: User A creates `/users/userA/shared_packets/p1` with `ownerId: "userB"`.
8. **Fake Timestamp Injection**: Creating a packet with client-supplied `createdAt: "2020-01-01T00:00:00Z"`.
9. **Terminal State Tampering**: Updating a packet already in `status: "accepted"` back to `status: "pending"` or changing `contentMarkdown`.
10. **Oversized Array / String DoS**: Sending a packet with 51 citations or `contentMarkdown` exceeding 50,000 chars.
11. **Audit Log Erasure/Tampering**: Attempting `update` or `delete` on `/users/userA/audit_logs/l1`.
12. **Blanket List Query**: Unauthenticated or cross-user `list` query on `/users/userA/shared_packets` or `/users/userA/audit_logs`.
