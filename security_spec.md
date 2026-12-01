# Wristify BD Firestore Security Specification

## 1. Data Invariants

1. **PII Isolation**: Customer phone numbers, full names, and street addresses live strictly in `/orders/{orderId}`. Non-admins can NEVER `get`, `list`, `update`, or `delete` `/orders/{orderId}`.
2. **Atomic Tracking Projection**: Creating `/orders/{orderId}` MUST atomically create its matching non-PII `/order_tracking/{orderId}_{normalizedPhone}` document in the same batch (`existsAfter`), and vice versa.
3. **No Enumeration / No Blanket Lists**: `/order_tracking/{trackingKey}` forbids `list` completely (`allow list: if false;`) and requires the exact composite key `WBD-XXXXXX_017XXXXXXXX` for single-document `get`.
4. **Initial State Enforcement**: Public order creation MUST start with `status == 'pending'`, `courierNote == ''`, valid BDT total math (`grandTotal == subtotal + deliveryFee`), bounded `items` (1..10), and `createdAt == request.time && updatedAt == request.time`.
5. **Verified Admin Gate**: Admin access requires `request.auth != null && request.auth.token.email_verified == true` AND either the bootstrapped owner email (`bctimasterclass@gmail.com`) or an existing `/admins/{uid}` document.
6. **Immutable Fields**: Once created, `orderId`, `createdAt`, `customerPhone`, `normalizedPhone`, `trackingKey`, and `items` cannot be tampered with during status updates.

## 2. The "Dirty Dozen" Malicious Payloads (All Must Return PERMISSION_DENIED)

1. **Shadow Field Injection on Create**: Creating `/orders/WBD-111111` with an extra ghost key `isAdminApproved: true`.
2. **Pre-Confirmed Status Spoofing**: Creating `/orders/WBD-111112` with `status: 'delivered'` instead of `'pending'`.
3. **Negative / Tampered Price Math**: Creating `/orders/WBD-111113` with `subtotal: 18500, deliveryFee: 0, grandTotal: 1`.
4. **Client Timestamp Forgery**: Creating `/orders/WBD-111114` with backdated `createdAt` instead of `serverTimestamp()`.
5. **Orphaned Order Without Tracking Doc**: Creating `/orders/WBD-111115` outside a batch without matching `/order_tracking/WBD-111115_01711004820`.
6. **Unauthenticated PII Read**: Unauthenticated `get(/orders/WBD-111111)`.
7. **Non-Admin Signed-In PII List**: Signed-in non-admin user calling `list(/orders)`.
8. **Email Spoofing Attack**: Signed-in token claiming `email: 'bctimasterclass@gmail.com'` with `email_verified: false`.
9. **Tracking Collection Scraping**: Calling `list(/order_tracking)` to dump all customer tracking keys.
10. **Self-Assigned Admin Escalation**: Non-admin user creating `/admins/{ownUid}` to escalate privileges.
11. **ID Poisoning / 1.5KB Oversized Doc ID**: Creating `/orders/` with a 1500-character invalid document ID.
12. **Value Poisoning on Update**: Updating `status` to a boolean `true` or injecting a 500-char `courierNote`.
