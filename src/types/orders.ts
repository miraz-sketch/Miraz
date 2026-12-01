export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

export interface OrderItem {
  id: string;
  name: string;
  price: number;
  qty: number;
}

export interface OrderRecord {
  orderId: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  deliveryZone: 'dhaka' | 'outside';
  paymentMethod: 'cod' | 'bkash';
  paymentTrxId: string;
  items: OrderItem[];
  itemCount: number;
  subtotal: number;
  deliveryFee: number;
  grandTotal: number;
  status: OrderStatus;
  courierNote: string;
  trackingKey?: string;
  createdAt: string;
  updatedAt: string;
}

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; colorClass: string; stepIndex: number }
> = {
  pending: {
    label: 'অর্ডার গৃহীত',
    colorClass: 'text-amber-800 bg-amber-50 border-amber-200',
    stepIndex: 0,
  },
  confirmed: {
    label: 'কনফার্মড',
    colorClass: 'text-emerald-800 bg-emerald-50 border-emerald-200',
    stepIndex: 1,
  },
  processing: {
    label: 'প্যাকিং ও কোয়ালিটি চেক',
    colorClass: 'text-sky-800 bg-sky-50 border-sky-200',
    stepIndex: 1,
  },
  shipped: {
    label: 'কুরিয়ারে হস্তান্তর',
    colorClass: 'text-indigo-800 bg-indigo-50 border-indigo-200',
    stepIndex: 2,
  },
  delivered: {
    label: 'ডেলিভারি সম্পন্ন',
    colorClass: 'text-success bg-light-surface-variant border-light-outline-variant',
    stepIndex: 3,
  },
  cancelled: {
    label: 'বাতিলকৃত',
    colorClass: 'text-light-error bg-light-error-container border-light-error/30',
    stepIndex: -1,
  },
};

export const STORE_WHATSAPP_NUMBER = '8801711004820';

export function buildStoreWhatsAppUrl(message: string): string {
  return `https://wa.me/${STORE_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

export function buildCustomerWhatsAppUrl(phone: string, message: string): string {
  const digits = phone.replace(/\D/g, '');
  let intlPhone = digits;
  if (digits.startsWith('0') && digits.length === 11) {
    intlPhone = '88' + digits;
  }
  return `https://wa.me/${intlPhone}?text=${encodeURIComponent(message)}`;
}
