import {
  Timestamp,
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { WATCH_BY_ID } from '../data/watches';
import type { OrderItem, OrderRecord, OrderStatus } from '../types/orders';
import { OperationType, db, handleFirestoreError } from './firebase';

const ORDER_ID_PATTERN = /^WBD-[0-9]{6}$/;
const NORMALIZED_PHONE_PATTERN = /^[0-9]{11,15}$/;

export function normalizeBdPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('880') && digits.length === 13) {
    return '0' + digits.slice(3);
  }
  return digits;
}

function generateOrderId(): string {
  const array = new Uint32Array(1);
  crypto.getRandomValues(array);
  const sixDigits = 100000 + (array[0] % 900000);
  return `WBD-${sixDigits}`;
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export interface PlaceOrderInput {
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  deliveryZone: 'dhaka' | 'outside';
  paymentMethod: 'cod' | 'bkash';
  paymentTrxId: string;
  items: Array<{ id: string; qty: number }>;
}

export interface TrackingViewRecord {
  orderId: string;
  customerFirstName: string;
  deliveryZone: 'dhaka' | 'outside';
  paymentMethod: 'cod' | 'bkash';
  items: OrderItem[];
  itemCount: number;
  subtotal: number;
  deliveryFee: number;
  grandTotal: number;
  status: OrderStatus;
  courierNote: string;
  createdAt: string;
  updatedAt: string;
}

export async function placeOrderInFirestore(
  input: PlaceOrderInput
): Promise<OrderRecord> {
  const customerName = input.customerName.trim().slice(0, 100);
  const customerPhone = input.customerPhone.trim().slice(0, 20);
  const normalizedPhone = normalizeBdPhone(customerPhone).slice(0, 15);
  const customerAddress = input.customerAddress.trim().slice(0, 250);
  const paymentTrxId = input.paymentTrxId.trim().slice(0, 64);

  if (customerName.length < 2) {
    throw new Error('অনুগ্রহ করে আপনার সঠিক পূর্ণ নাম লিখুন।');
  }
  if (!NORMALIZED_PHONE_PATTERN.test(normalizedPhone)) {
    throw new Error('সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)।');
  }
  if (input.items.length === 0 || input.items.length > 10) {
    throw new Error('অর্ডারের জন্য অন্তত একটি ঘড়ি নির্বাচন করুন।');
  }

  const validatedItems: OrderItem[] = [];
  let subtotal = 0;
  let itemCount = 0;

  for (const entry of input.items) {
    const product = WATCH_BY_ID[entry.id];
    const qty = Math.floor(Number(entry.qty));
    if (!product || qty < 1 || qty > 20) {
      throw new Error('অবৈধ ঘড়ি বা সংখ্যা নির্বাচন করা হয়েছে।');
    }
    validatedItems.push({
      id: product.id,
      name: product.name,
      price: product.price,
      qty,
    });
    subtotal += product.price * qty;
    itemCount += qty;
  }

  const deliveryFee = input.deliveryZone === 'outside' ? 150 : 0;
  const grandTotal = subtotal + deliveryFee;
  const orderId = generateOrderId();
  const trackingKey = `${orderId}_${normalizedPhone}`;
  const customerFirstName = (customerName.split(/\s+/)[0] || customerName).slice(0, 40);

  const batch = writeBatch(db);
  const orderRef = doc(db, 'orders', orderId);
  const trackingRef = doc(db, 'order_tracking', trackingKey);

  batch.set(orderRef, {
    orderId,
    customerName,
    customerPhone,
    normalizedPhone,
    customerAddress,
    deliveryZone: input.deliveryZone,
    paymentMethod: input.paymentMethod,
    paymentTrxId,
    items: validatedItems,
    itemCount,
    subtotal,
    deliveryFee,
    grandTotal,
    status: 'pending',
    courierNote: '',
    trackingKey,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(trackingRef, {
    orderId,
    customerFirstName,
    deliveryZone: input.deliveryZone,
    paymentMethod: input.paymentMethod,
    items: validatedItems,
    itemCount,
    subtotal,
    deliveryFee,
    grandTotal,
    status: 'pending',
    courierNote: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `orders/${orderId}`);
  }

  const nowIso = new Date().toISOString();
  return {
    orderId,
    customerName,
    customerPhone,
    customerAddress,
    deliveryZone: input.deliveryZone,
    paymentMethod: input.paymentMethod,
    paymentTrxId,
    items: validatedItems,
    itemCount,
    subtotal,
    deliveryFee,
    grandTotal,
    status: 'pending',
    courierNote: '',
    trackingKey,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function trackOrderInFirestore(
  rawOrderId: string,
  rawPhone: string
): Promise<TrackingViewRecord | null> {
  const orderId = rawOrderId.trim().toUpperCase();
  const normalizedPhone = normalizeBdPhone(rawPhone);

  if (!ORDER_ID_PATTERN.test(orderId) || !NORMALIZED_PHONE_PATTERN.test(normalizedPhone)) {
    return null;
  }

  const trackingKey = `${orderId}_${normalizedPhone}`;
  const path = `order_tracking/${trackingKey}`;
  try {
    const snap = await getDoc(doc(db, 'order_tracking', trackingKey));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      orderId: String(d.orderId || orderId),
      customerFirstName: String(d.customerFirstName || ''),
      deliveryZone: d.deliveryZone === 'outside' ? 'outside' : 'dhaka',
      paymentMethod: d.paymentMethod === 'bkash' ? 'bkash' : 'cod',
      items: Array.isArray(d.items) ? (d.items as OrderItem[]) : [],
      itemCount: Number(d.itemCount || 0),
      subtotal: Number(d.subtotal || 0),
      deliveryFee: Number(d.deliveryFee || 0),
      grandTotal: Number(d.grandTotal || 0),
      status: (d.status as OrderStatus) || 'pending',
      courierNote: String(d.courierNote || ''),
      createdAt: toIsoString(d.createdAt),
      updatedAt: toIsoString(d.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeAdminOrders(
  onOrders: (orders: OrderRecord[]) => void,
  onPermissionOrError: (message: string) => void
): Unsubscribe {
  const q = query(collection(db, 'orders'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: OrderRecord[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          orderId: String(d.orderId || docSnap.id),
          customerName: String(d.customerName || ''),
          customerPhone: String(d.customerPhone || ''),
          customerAddress: String(d.customerAddress || ''),
          deliveryZone: d.deliveryZone === 'outside' ? 'outside' : 'dhaka',
          paymentMethod: d.paymentMethod === 'bkash' ? 'bkash' : 'cod',
          paymentTrxId: String(d.paymentTrxId || ''),
          items: Array.isArray(d.items) ? (d.items as OrderItem[]) : [],
          itemCount: Number(d.itemCount || 0),
          subtotal: Number(d.subtotal || 0),
          deliveryFee: Number(d.deliveryFee || 0),
          grandTotal: Number(d.grandTotal || 0),
          status: (d.status as OrderStatus) || 'pending',
          courierNote: String(d.courierNote || ''),
          trackingKey: String(
            d.trackingKey ||
              `${String(d.orderId || docSnap.id)}_${normalizeBdPhone(String(d.customerPhone || ''))}`
          ),
          createdAt: toIsoString(d.createdAt),
          updatedAt: toIsoString(d.updatedAt),
        };
      });
      onOrders(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'orders');
      } catch {
        onPermissionOrError(
          'এই অ্যাকাউন্টে অ্যাডমিন অনুমতি নেই। অনুগ্রহ করে অনুমোদিত অ্যাডমিন Google অ্যাকাউন্ট দিয়ে সাইন-ইন করুন।'
        );
      }
    }
  );
}

export async function updateAdminOrderInFirestore(
  orderId: string,
  trackingKey: string,
  status: OrderStatus,
  courierNote: string
): Promise<void> {
  const sanitizedNote = courierNote.trim().slice(0, 200);
  const batch = writeBatch(db);
  batch.update(doc(db, 'orders', orderId), {
    status,
    courierNote: sanitizedNote,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'order_tracking', trackingKey), {
    status,
    courierNote: sanitizedNote,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export async function deleteAdminOrderInFirestore(
  orderId: string,
  trackingKey: string
): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'orders', orderId));
  batch.delete(doc(db, 'order_tracking', trackingKey));

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `orders/${orderId}`);
  }
}
