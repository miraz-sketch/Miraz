/**
 * Payload-First Security TDD Spec for Wristify BD Firestore Rules.
 * Covers the 12 "Dirty Dozen" adversarial payloads defined in security_spec.md.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  collection: string;
  operation: 'create' | 'get' | 'list' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payload?: Record<string, unknown>;
  notes: string;
}

export const DIRTY_DOZEN_SECURITY_CASES: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Shadow Field Injection on Order Create',
    collection: 'orders/WBD-111111',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { orderId: 'WBD-111111', isAdminApproved: true },
    notes: 'Rejected by strict data.keys().hasOnly() whitelist in isValidOrder().',
  },
  {
    id: 2,
    name: 'Pre-Confirmed Status Spoofing',
    collection: 'orders/WBD-111112',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { orderId: 'WBD-111112', status: 'delivered' },
    notes: 'Rejected because create enforces incoming().status == "pending".',
  },
  {
    id: 3,
    name: 'Tampered Price Math',
    collection: 'orders/WBD-111113',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { subtotal: 18500, deliveryFee: 0, grandTotal: 1 },
    notes: 'Rejected by grandTotal == subtotal + deliveryFee check in isValidOrder().',
  },
  {
    id: 4,
    name: 'Client Timestamp Forgery',
    collection: 'orders/WBD-111114',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    notes: 'Rejected by createdAt == request.time && updatedAt == request.time.',
  },
  {
    id: 5,
    name: 'Orphaned Order Without Atomic Tracking Projection',
    collection: 'orders/WBD-111115',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    notes: 'Rejected by existsAfter(/databases/$(database)/documents/order_tracking/$(incoming().trackingKey)).',
  },
  {
    id: 6,
    name: 'Unauthenticated PII Read',
    collection: 'orders/WBD-111111',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    notes: 'Rejected because /orders/{orderId} allows get strictly for isAdmin().',
  },
  {
    id: 7,
    name: 'Non-Admin Signed-In PII List',
    collection: 'orders',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    notes: 'Rejected because /orders allows list strictly for isAdmin().',
  },
  {
    id: 8,
    name: 'Unverified Email Spoofing Attack',
    collection: 'orders',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    notes: 'Rejected because isAdmin() mandates request.auth.token.email_verified == true.',
  },
  {
    id: 9,
    name: 'Order Tracking Collection Scraping',
    collection: 'order_tracking',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    notes: 'Rejected by explicit allow list: if false; on /order_tracking.',
  },
  {
    id: 10,
    name: 'Self-Assigned Admin Role Escalation',
    collection: 'admins/attackerUid',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    notes: 'Rejected because /admins/{adminUid} create requires existing isAdmin().',
  },
  {
    id: 11,
    name: 'Oversized Document ID Poisoning',
    collection: 'orders/' + 'A'.repeat(1500),
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    notes: 'Rejected by isValidOrderId() size and regex guard.',
  },
  {
    id: 12,
    name: 'Value Poisoning on Admin Update',
    collection: 'orders/WBD-111111',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { status: true, courierNote: 'X'.repeat(500) },
    notes: 'Rejected because isValidOrder(incoming(), orderId) wraps the update gate.',
  },
];
