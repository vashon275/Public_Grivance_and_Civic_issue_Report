# CivicConnect Security Specification (Phase 0)

## 1. Data Invariants
1. **Identity Isolation**: A user can only create or read their own `usersPrivate/{userId}` document (except verified Admins). Citizen contact details (`email`, `phone`, `ward`) never appear in `complaints`, `issuePins`, or `userProfiles`.
2. **Role Integrity**: On `userProfiles/{userId}` creation, non-admin users are strictly locked to `role == 'citizen'`, empty `departmentId`, and `active == true`. Only verified Admins can assign `officer` or `admin` roles or update `departmentId`.
3. **Sequential Complaint Integrity**: `complaints/{complaintId}` must match the exact `CC-YYYY-NNNNNN` pattern, enforce `reporterId == request.auth.uid`, enforce `status == 'submitted'` at creation, and require a matching server-timestamp `createdAt == request.time`.
4. **Workflow & Terminal State Locking**: Citizens cannot self-verify, self-assign, or self-resolve complaints. Officers can only update complaints assigned to their UID (`assignedOfficerId == request.auth.uid`) along valid forward states (`assigned -> in_progress -> resolved`). Terminal states (`resolved`, `rejected`) cannot be altered except by verified Admins.
5. **No Orphaned Timeline Events**: Events under `complaints/{complaintId}/events/{eventId}` must verify that the parent complaint exists via `exists()` / `get()` and match the actor's UID and current role.
6. **Non-PII Public Pins**: `issuePins/{complaintId}` stores strictly non-identifying civic map metadata (complaintNumber, title, category, status, locationLat, locationLng, createdAt) so nearby duplicate detection never exposes citizen identities.

## 2. Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. **Self-Assigned Admin Role on Registration**: `POST /userProfiles/{uid}` with `{ role: "admin", ... }` by a normal citizen.
2. **Email Spoofing Admin Bypass**: Request claiming `email: "blue2727v@gmail.com"` with `email_verified: false`.
3. **Shadow Ghost Field Injection**: `POST /complaints/{id}` including an undeclared `{ isVerified: true }` field.
4. **PII Read by Non-Owner Citizen**: `GET /usersPrivate/{otherUid}` by an unrelated authenticated citizen.
5. **Blanket Complaint Scraping**: `LIST /complaints` by a citizen without `where('reporterId', '==', uid)`.
6. **Direct Status Jump by Citizen**: `PATCH /complaints/{id}` with `{ status: "resolved" }` by the reporter citizen.
7. **Post-Resolution Tampering by Officer**: `PATCH /complaints/{id}` modifying `resolutionNote` after `status == 'resolved'`.
8. **Cross-Officer Hijack**: Officer B attempting to update a complaint assigned to Officer A.
9. **ID Poisoning**: `CREATE /complaints/<1500-char-invalid-id!@#>` bypassing `isValidId()`.
10. **Value Poisoning on Whitelisted Key**: `PATCH /complaints/{id}` setting `resolutionNote` to a boolean or 20,000-character string.
11. **Timestamp Forgery**: `CREATE /complaints/{id}` with a client-supplied backdated `createdAt`.
12. **Forged Notification Injection**: Citizen attempting to create a notification targeting another user's `userId` for an arbitrary complaint.

## 3. Verification Checkpoints
- All `allow update` blocks wrap logic with `isValid[Entity](incoming())` and named action branches using `affectedKeys().hasOnly(...)`.
- ESLint (`@firebase/eslint-plugin-security-rules`) passes with 0 errors before finalizing `firestore.rules`.
