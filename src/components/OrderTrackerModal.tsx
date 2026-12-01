import { FormEvent, useEffect, useState } from 'react';
import { formatBDT } from '../data/watches';
import {
  ORDER_STATUS_META,
  OrderRecord,
  buildStoreWhatsAppUrl,
} from '../types/orders';
import { WhatsAppIcon } from './WhatsAppButton';

interface OrderTrackerModalProps {
  isOpen: boolean;
  initialOrderId?: string;
  initialPhone?: string;
  onClose: () => void;
}

const TRACKING_STEPS = [
  { key: 'pending', label: 'অর্ডার গৃহীত' },
  { key: 'confirmed', label: 'কনফার্ম ও চেক' },
  { key: 'shipped', label: 'কুরিয়ারে হস্তান্তর' },
  { key: 'delivered', label: 'ডেলিভারি সম্পন্ন' },
];

export function OrderTrackerModal({
  isOpen,
  initialOrderId = '',
  initialPhone = '',
  onClose,
}: OrderTrackerModalProps) {
  const [orderId, setOrderId] = useState(initialOrderId);
  const [phone, setPhone] = useState(initialPhone);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [order, setOrder] = useState<OrderRecord | null>(null);

  useEffect(() => {
    if (isOpen) {
      if (initialOrderId) setOrderId(initialOrderId);
      if (initialPhone) setPhone(initialPhone);
      setError('');
    }
  }, [isOpen, initialOrderId, initialPhone]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleTrack = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedId = orderId.trim().toUpperCase();
    const trimmedPhone = phone.trim();

    if (!trimmedId || !trimmedPhone) {
      setError('অর্ডার আইডি এবং মোবাইল নম্বর দুটিই লিখুন।');
      return;
    }

    setLoading(true);
    setError('');
    setOrder(null);

    try {
      const params = new URLSearchParams({
        orderId: trimmedId,
        phone: trimmedPhone,
      });
      const res = await fetch(`/api/orders/track?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'অর্ডার খুঁজে পাওয়া যায়নি।');
        return;
      }
      setOrder(data.order as OrderRecord);
    } catch {
      setError('সার্ভারের সাথে সংযোগ করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।');
    } finally {
      setLoading(false);
    }
  };

  const statusMeta = order ? ORDER_STATUS_META[order.status] : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-gutter-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-tracker-title"
    >
      <div
        className="fixed inset-0 bg-light-on-surface/45"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-md bg-light-surface-container-lowest border border-light-outline-variant shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-gutter-md bg-light-surface-container-lowest border-b border-light-outline-variant px-gutter-lg py-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            <span
              className="material-symbols-outlined text-title-lg text-light-primary"
              aria-hidden="true"
            >
              local_shipping
            </span>
            <h2
              id="order-tracker-title"
              className="font-headline text-title-lg text-light-on-surface"
            >
              অর্ডার ট্র্যাক করুন
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="অর্ডার ট্র্যাকার বন্ধ করুন"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-accent shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <div className="p-gutter-lg flex flex-col gap-gutter-lg">
          <form onSubmit={handleTrack} className="flex flex-col gap-gutter-md">
            <p className="font-body text-body-sm text-light-on-surface-variant">
              আপনার অর্ডার কনফার্মেশন আইডি এবং অর্ডারে ব্যবহৃত মোবাইল নম্বর দিয়ে লাইভ ডেলিভারি অবস্থা জানুন।
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="track-order-id"
                  className="font-label text-label-md text-light-on-surface"
                >
                  অর্ডার আইডি
                </label>
                <input
                  id="track-order-id"
                  type="text"
                  required
                  value={orderId}
                  onChange={(e) => setOrderId(e.target.value)}
                  placeholder="WBD-123456"
                  className="rounded-sm border border-light-outline-variant bg-light-surface px-gutter-md py-2 font-body text-body-md text-light-on-surface uppercase focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                />
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="track-phone"
                  className="font-label text-label-md text-light-on-surface"
                >
                  মোবাইল নম্বর
                </label>
                <input
                  id="track-phone"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="017XX-XXXXXX"
                  className="rounded-sm border border-light-outline-variant bg-light-surface px-gutter-md py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                />
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-sm bg-light-error-container text-light-on-error-container px-gutter-md py-2.5 font-body text-body-sm"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-gutter-sm rounded-sm bg-light-primary text-light-on-primary px-gutter-lg py-2.5 font-label text-label-lg transition-colors duration-state-change ease-out hover:bg-light-primary-container disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-accent cursor-pointer"
            >
              {loading ? 'খোঁজা হচ্ছে...' : 'অর্ডার অবস্থা দেখুন'}
            </button>
          </form>

          {order && statusMeta && (
            <div className="rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-low p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-gutter-sm border-b border-light-outline-variant">
                <div className="flex flex-col">
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    অর্ডার আইডি
                  </span>
                  <span className="font-title text-title-md text-light-primary tabular-nums">
                    {order.orderId}
                  </span>
                </div>
                <span className="font-label text-label-md text-light-on-surface">
                  বর্তমান অবস্থা: <strong className="text-light-primary">{statusMeta.label}</strong>
                </span>
              </div>

              {/* 4-Step Progress Bar */}
              {order.status !== 'cancelled' ? (
                <ol className="grid grid-cols-4 gap-2">
                  {TRACKING_STEPS.map((step, idx) => {
                    const completed = idx <= statusMeta.stepIndex;
                    return (
                      <li key={step.key} className="flex flex-col gap-1.5">
                        <div
                          className={`h-1.5 rounded-full transition-colors ${
                            completed ? 'bg-light-primary' : 'bg-light-outline-variant'
                          }`}
                        />
                        <span
                          className={`text-label-sm leading-tight ${
                            completed
                              ? 'text-light-on-surface font-semibold'
                              : 'text-light-on-surface-variant'
                          }`}
                        >
                          {step.label}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <div className="rounded-sm bg-light-error-container text-light-on-error-container px-gutter-md py-2 text-body-sm">
                  এই অর্ডারটি বাতিল করা হয়েছে। বিস্তারিত জানতে WhatsApp-এ যোগাযোগ করুন।
                </div>
              )}

              {order.courierNote && (
                <div className="rounded-sm bg-light-surface-container-lowest border border-light-outline-variant px-gutter-md py-2.5">
                  <span className="block text-label-sm text-light-secondary">
                    কুরিয়ার / ডেলিভারি নোট
                  </span>
                  <p className="font-body text-body-sm text-light-on-surface mt-0.5">
                    {order.courierNote}
                  </p>
                </div>
              )}

              <div className="flex flex-col gap-1.5 text-body-sm border-t border-light-outline-variant pt-gutter-sm">
                <div className="flex justify-between gap-2">
                  <span className="text-light-on-surface-variant">গ্রাহকের নাম</span>
                  <span className="font-semibold text-light-on-surface">{order.customerName}</span>
                </div>
                {order.customerAddress && (
                  <div className="flex justify-between gap-2">
                    <span className="text-light-on-surface-variant">ঠিকানা</span>
                    <span className="text-right text-light-on-surface">{order.customerAddress}</span>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <span className="text-light-on-surface-variant">ঘড়ির বিবরণ</span>
                  <span className="text-right text-light-on-surface">
                    {order.items
                      .map((item) => `${item.name} × ${item.qty.toLocaleString('bn-BD')}`)
                      .join(', ')}
                  </span>
                </div>
                <div className="flex justify-between gap-2 pt-1.5 border-t border-light-outline-variant">
                  <span className="text-light-on-surface-variant">সর্বমোট মূল্য</span>
                  <span className="font-title text-title-md text-light-primary tabular-nums">
                    {formatBDT(order.grandTotal)}
                  </span>
                </div>
              </div>

              <a
                href={buildStoreWhatsAppUrl(
                  `আসসালামু আলাইকুম, আমার Wristify BD অর্ডার ${order.orderId} সম্পর্কে জানতে চাই।`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-sm bg-[#1B7A43] text-white px-gutter-md py-2.5 font-label text-label-md hover:bg-[#156336] transition-colors"
              >
                <WhatsAppIcon className="w-4 h-4 shrink-0" />
                <span>WhatsApp-এ সাপোর্ট নিন</span>
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
