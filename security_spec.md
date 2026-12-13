# Mini Shop Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default Deny**: Every unmatched path is strictly denied (`allow read, write: if false;`).
2. **Verified Identity**: All authenticated writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **PII Isolation**: Phone numbers, shipping addresses, and linked bank accounts live exclusively in `/users/{userId}/private/{docId}` and are readable/writable only by `request.auth.uid == userId` (with Master Gate verification of parent `/users/{userId}`) or an authorized admin.
4. **Bounded Collections & Arrays**: `addresses.size() <= 3`, `bankAccounts.size() <= 1`, `cart.size() <= 50`, `notifications.size() <= 50`, `items.size() <= 50`.
5. **Immutable Identity & Timestamps**: `uid`, `ownerUid`, `customerId`, `orderId`, and `createdAt` cannot be modified after creation; `createdAt == request.time` on create and `updatedAt == request.time` on create/update.
6. **Payment Integrity**: Customers can create orders ONLY in `pending_payment` / `ລໍຖ້າຊຳລະ` / `waiting` state and can NEVER self-approve payment (`paymentStatus: 'ຈ່າຍແລ້ວ'` or `paymentApprovalState: 'approved'`). Only Admin can approve/reject payments or modify tracking/cancelled/completed outcomes.
7. **Terminal State Locking**: Once an order reaches `delivered` or `cancelled`, non-admin users cannot alter status or payment fields (on `delivered`, customer may only attach a review once).
8. **Secure List Queries**: Listing `/orders` enforces `resource.data.ownerUid == request.auth.uid` (or bootstrapped admin with `email_verified == true`) with zero `get()`/`exists()` lookups inside `allow list`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on User Create**: Creating `/users/{uid}` with an extra ghost field `isAdmin: true`. -> MUST BE `PERMISSION_DENIED`.
2. **Email Spoofing Attack**: Reading `/orders` with `email: 'phonethipkhommavong@gmail.com'` while `email_verified: false`. -> MUST BE `PERMISSION_DENIED`.
3. **PII Blanket Read**: User B attempting `get` on `/users/userA/private/profile`. -> MUST BE `PERMISSION_DENIED`.
4. **Owner Spoofing on Order Create**: User A creating `/orders/ORD-1` with `ownerUid: 'userB'`. -> MUST BE `PERMISSION_DENIED`.
5. **Self-Approving Payment on Create**: User A creating `/orders/ORD-2` with `paymentStatus: 'ຈ່າຍແລ້ວ'` or `fulfillmentStage: 'paid'`. -> MUST BE `PERMISSION_DENIED`.
6. **Self-Approving Payment on Update**: User A updating their own pending order to `paymentStatus: 'ຈ່າຍແລ້ວ'` and `paymentApprovalState: 'approved'`. -> MUST BE `PERMISSION_DENIED`.
7. **Address Array Limit Bypass**: User A saving 4 addresses in `/users/{uid}/private/profile` (max is 3). -> MUST BE `PERMISSION_DENIED`.
8. **Bank Account Array Limit Bypass**: User A saving 2 bank accounts in `/users/{uid}/private/profile` (max is 1). -> MUST BE `PERMISSION_DENIED`.
9. **Path ID Poisoning**: Creating `/orders/invalid$id/../../hack` or a 200-char ID. -> MUST BE `PERMISSION_DENIED`.
10. **Immutable Timestamp Tampering**: Updating `/orders/ORD-1` with a forged client timestamp (`updatedAt != request.time`) or modifying `createdAt`. -> MUST BE `PERMISSION_DENIED`.
11. **Terminal State Re-opening**: Customer attempting to update `fulfillmentStage` on a `cancelled` or `delivered` order back to `pending_payment`. -> MUST BE `PERMISSION_DENIED`.
12. **Unauthorized Admin Settings Overwrite**: Non-admin customer attempting to update `/settings/receiving_bank` or `/stores/store-1` or `/admins/{uid}`. -> MUST BE `PERMISSION_DENIED`.
