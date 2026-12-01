import { FormEvent, useEffect, useState } from 'react';
import { WATCH_BY_ID, formatBDT } from '../data/watches';
import { OrderRecord, buildStoreWhatsAppUrl } from '../types/orders';
import { ResilientImage } from './ResilientImage';
import { WhatsAppIcon } from './WhatsAppButton';

export interface BagItem {
  id: string;
  qty: number;
}

interface BagDrawerProps {
  isOpen: boolean;
  bag: BagItem[];
  onClose: () => void;
  onUpdateQty: (id: string, delta: number) => void;
  onClearBag: () => void;
  onTrackOrder: (orderId: string, phone: string) => void;
}

export function BagDrawer({
  isOpen,
  bag,
  onClose,
  onUpdateQty,
  onClearBag,
  onTrackOrder,
}: BagDrawerProps) {
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [deliveryZone, setDeliveryZone] = useState<'dhaka' | 'outside'>('dhaka');
  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'bkash'>('cod');
  const [paymentTrxId, setPaymentTrxId] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (bag.length > 0 && confirmedOrder) {
      setConfirmedOrder(null);
    }
  }, [bag.length, confirmedOrder]);

  if (!isOpen) return null;

  const subtotal = bag.reduce((sum, item) => {
    const watch = WATCH_BY_ID[item.id];
    return watch ? sum + watch.price * item.qty : sum;
  }, 0);

  const deliveryFee = bag.length > 0 && deliveryZone === 'outside' ? 150 : 0;
  const grandTotal = subtotal + deliveryFee;
  const totalItems = bag.reduce((sum, item) => sum + item.qty, 0);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (bag.length === 0 || submitting) return;

    const trimmedName = customerName.trim();
    const cleanedPhone = customerPhone.replace(/[\s-]/g, '');
    if (!trimmedName) {
      setFormError('অনুগ্রহ করে আপনার পূর্ণ নাম লিখুন।');
      return;
    }
    if (cleanedPhone.length < 11) {
      setFormError('সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)।');
      return;
    }

    setFormError('');
    setSubmitting(true);

    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: trimmedName,
          customerPhone: customerPhone.trim(),
          customerAddress: customerAddress.trim(),
          deliveryZone,
          paymentMethod,
          paymentTrxId: paymentMethod === 'bkash' ? paymentTrxId.trim() : '',
          items: bag.map((item) => ({ id: item.id, qty: item.qty })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || 'অর্ডার জমা দেওয়া যায়নি। আবার চেষ্টা করুন।');
        return;
      }

      setConfirmedOrder(data.order as OrderRecord);
      onClearBag();
      setCustomerName('');
      setCustomerPhone('');
      setCustomerAddress('');
      setPaymentTrxId('');
    } catch {
      setFormError('সার্ভারের সাথে সংযোগ করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyOrderId = async (orderId: string) => {
    try {
      await navigator.clipboard.writeText(orderId);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted iframes
    }
  };

  return (
    <div
      id="bag-overlay"
      className="fixed inset-0 z-50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bag-drawer-title"
    >
      <div
        id="bag-backdrop"
        className="fixed inset-0 bg-light-on-surface/40"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className="fixed inset-y-0 right-0 w-full max-w-md bg-light-surface-container-lowest border-l border-light-outline-variant shadow-2xl flex flex-col justify-between overflow-y-auto">
        <div className="sticky top-0 z-10 bg-light-surface-container-lowest p-gutter-lg border-b border-light-outline-variant flex items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            <span className="material-symbols-outlined text-title-lg text-light-primary" aria-hidden="true">
              shopping_bag
            </span>
            <h2 id="bag-drawer-title" className="font-headline text-title-lg text-light-on-surface">
              আপনার ওয়াচ ব্যাগ
            </h2>
          </div>

          <button
            id="close-bag-btn"
            type="button"
            onClick={onClose}
            aria-label="ব্যাগ বন্ধ করুন"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface transition-colors duration-state-change ease-out hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-accent cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <div className="flex-1 p-gutter-lg flex flex-col gap-gutter-lg">
          {/* Cart Items */}
          {bag.length === 0 && !confirmedOrder ? (
            <div className="rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-low p-gutter-lg flex flex-col items-start gap-gutter-sm">
              <p className="font-body text-body-md text-light-on-surface-variant">
                আপনার ব্যাগ খালি। কালেকশন থেকে একটি ঘড়ি নির্বাচন করুন।
              </p>
              <a
                href="#collection"
                onClick={onClose}
                className="inline-flex items-center justify-center rounded-sm bg-light-primary text-light-on-primary px-gutter-md py-2 font-label text-label-md hover:bg-light-primary-container transition-colors"
              >
                কালেকশন দেখুন
              </a>
            </div>
          ) : (
            bag.length > 0 && (
              <div className="flex flex-col gap-gutter-md">
                {bag.map((item) => {
                  const watch = WATCH_BY_ID[item.id];
                  if (!watch) return null;
                  return (
                    <div
                      key={watch.id}
                      className="flex items-center gap-gutter-md rounded-DEFAULT border border-light-outline-variant p-gutter-sm bg-light-surface"
                    >
                      <ResilientImage
                        src={watch.image}
                        alt={watch.name}
                        fallbackLabel={watch.name}
                        className="w-16 h-16 rounded-sm object-cover bg-light-surface-container-low shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="font-title text-label-lg text-light-on-surface truncate">
                          {watch.name}
                        </p>
                        <p className="font-label text-mono-sm text-light-secondary tabular-nums">
                          {formatBDT(watch.price)}
                        </p>
                      </div>
                      <div className="flex items-center gap-gutter-xs shrink-0">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(watch.id, -1)}
                          aria-label={`${watch.name} সংখ্যা কমান`}
                          className="w-8 h-8 rounded-sm border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low font-label text-label-md flex items-center justify-center cursor-pointer"
                        >
                          −
                        </button>
                        <span className="w-6 text-center font-label text-label-md tabular-nums">
                          {item.qty.toLocaleString('bn-BD')}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(watch.id, 1)}
                          aria-label={`${watch.name} সংখ্যা বাড়ান`}
                          className="w-8 h-8 rounded-sm border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low font-label text-label-md flex items-center justify-center cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          )}

          {/* Direct Order Form */}
          {bag.length > 0 && !confirmedOrder && (
            <form
              id="direct-order-form"
              onSubmit={handleSubmit}
              className="flex flex-col gap-gutter-md pt-gutter-md border-t border-light-outline-variant"
            >
              <h3 className="font-title text-title-md text-light-on-surface">
                সরাসরি অর্ডারের তথ্য
              </h3>

              {formError && (
                <div
                  role="alert"
                  className="rounded-sm bg-light-error-container text-light-on-error-container px-gutter-md py-2 font-body text-body-sm"
                >
                  {formError}
                </div>
              )}

              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="customer-name" className="font-label text-label-md text-light-on-surface">
                  আপনার পূর্ণ নাম
                </label>
                <input
                  id="customer-name"
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="তানভীর আহমেদ"
                  className="rounded-sm border border-light-outline-variant bg-light-surface px-gutter-md py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                />
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="customer-phone" className="font-label text-label-md text-light-on-surface">
                  মোবাইল নম্বর
                </label>
                <input
                  id="customer-phone"
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="017XX-XXXXXX"
                  className="rounded-sm border border-light-outline-variant bg-light-surface px-gutter-md py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                />
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="customer-address" className="font-label text-label-md text-light-on-surface">
                  ডেলিভারি ঠিকানা
                </label>
                <input
                  id="customer-address"
                  type="text"
                  value={customerAddress}
                  onChange={(e) => setCustomerAddress(e.target.value)}
                  placeholder="বাড়ি/রোড/এলাকা (যেমন: বনানী, ঢাকা)"
                  className="rounded-sm border border-light-outline-variant bg-light-surface px-gutter-md py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                />
              </div>

              <div className="grid grid-cols-2 gap-gutter-sm">
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="delivery-zone" className="font-label text-label-md text-light-on-surface">
                    ডেলিভারি এলাকা
                  </label>
                  <select
                    id="delivery-zone"
                    value={deliveryZone}
                    onChange={(e) => setDeliveryZone(e.target.value as 'dhaka' | 'outside')}
                    className="rounded-sm border border-light-outline-variant bg-light-surface px-gutter-sm py-2 font-body text-body-sm text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                  >
                    <option value="dhaka">ঢাকার ভেতরে (ফ্রি)</option>
                    <option value="outside">ঢাকার বাইরে (৳১৫০)</option>
                  </select>
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="payment-method" className="font-label text-label-md text-light-on-surface">
                    পেমেন্ট মাধ্যম
                  </label>
                  <select
                    id="payment-method"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as 'cod' | 'bkash')}
                    className="rounded-sm border border-light-outline-variant bg-light-surface px-gutter-sm py-2 font-body text-body-sm text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                  >
                    <option value="cod">ক্যাশ অন ডেলিভারি</option>
                    <option value="bkash">বিকাশ / নগদ</option>
                  </select>
                </div>
              </div>

              {paymentMethod === 'bkash' && (
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="payment-trx" className="font-label text-label-md text-light-on-surface">
                    বিকাশ / নগদ TrxID (ঐচ্ছিক)
                  </label>
                  <input
                    id="payment-trx"
                    type="text"
                    value={paymentTrxId}
                    onChange={(e) => setPaymentTrxId(e.target.value)}
                    placeholder="যেমন: 9K7M2P4X1Q (পেমেন্ট করলে লিখুন)"
                    className="rounded-sm border border-light-outline-variant bg-light-surface px-gutter-md py-2 font-body text-body-sm text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                  />
                </div>
              )}

              <div className="flex flex-col gap-1 pt-gutter-sm border-t border-light-outline-variant">
                <div className="flex items-center justify-between text-body-sm text-light-on-surface-variant">
                  <span>ঘড়ির মূল্য ({totalItems.toLocaleString('bn-BD')}টি)</span>
                  <span className="tabular-nums">{formatBDT(subtotal)}</span>
                </div>
                <div className="flex items-center justify-between text-body-sm text-light-on-surface-variant">
                  <span>ডেলিভারি চার্জ</span>
                  <span className="tabular-nums">
                    {deliveryFee === 0 ? 'ফ্রি' : formatBDT(deliveryFee)}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-2 mt-1 border-t border-light-outline-variant">
                  <span className="font-body text-body-md text-light-on-surface">সর্বমোট মূল্য</span>
                  <span id="bag-total" className="font-title text-title-lg text-light-primary tabular-nums">
                    {formatBDT(grandTotal)}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-gutter-sm rounded-sm bg-light-primary text-light-on-primary px-gutter-lg py-3 font-label text-label-lg transition-colors duration-state-change ease-out hover:bg-light-primary-container disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-accent cursor-pointer"
              >
                {submitting ? 'অর্ডার সংরক্ষণ হচ্ছে...' : 'অর্ডার নিশ্চিত করুন'}
              </button>
            </form>
          )}

          {/* Order Confirmation State */}
          {confirmedOrder && (
            <div
              id="order-success"
              className="rounded-DEFAULT bg-light-surface-container-low border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="material-symbols-outlined text-headline-md text-success" aria-hidden="true">
                  check_circle
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyOrderId(confirmedOrder.orderId)}
                  className="inline-flex items-center gap-1 font-label text-label-md text-light-secondary hover:text-light-primary tabular-nums cursor-pointer"
                  title="অর্ডার আইডি কপি করুন"
                >
                  <span>{confirmedOrder.orderId}</span>
                  <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                    {copiedId ? 'check' : 'content_copy'}
                  </span>
                </button>
              </div>
              <h3 className="font-title text-title-md text-light-on-surface">
                অর্ডার কনফার্ম হয়েছে!
              </h3>
              <p className="font-body text-body-md text-light-on-surface-variant">
                ধন্যবাদ, {confirmedOrder.customerName}। আপনার Wristify BD অর্ডার ({formatBDT(confirmedOrder.grandTotal)}) সার্ভারে সংরক্ষিত হয়েছে। আমাদের ঢাকা কুরিয়ার টিম শীঘ্রই {confirmedOrder.customerPhone} নম্বরে কল করবে।
              </p>
              <dl className="grid grid-cols-2 gap-2 pt-2 mt-1 border-t border-light-outline-variant text-body-sm">
                <div>
                  <dt className="text-light-on-surface-variant">ডেলিভারি</dt>
                  <dd className="font-semibold text-light-on-surface">
                    {confirmedOrder.deliveryZone === 'dhaka' ? 'ঢাকায় সেম-ডে (ফ্রি)' : 'সারা দেশে ৪৮ ঘণ্টা'}
                  </dd>
                </div>
                <div>
                  <dt className="text-light-on-surface-variant">পেমেন্ট</dt>
                  <dd className="font-semibold text-light-on-surface">
                    {confirmedOrder.paymentMethod === 'cod' ? 'ক্যাশ অন ডেলিভারি' : 'বিকাশ / নগদ'}
                  </dd>
                </div>
              </dl>

              <div className="flex flex-col gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    const id = confirmedOrder.orderId;
                    const ph = confirmedOrder.customerPhone;
                    setConfirmedOrder(null);
                    onClose();
                    onTrackOrder(id, ph);
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-sm bg-light-primary text-light-on-primary px-gutter-md py-2.5 font-label text-label-md hover:bg-light-primary-container transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    local_shipping
                  </span>
                  <span>লাইভ অর্ডার ট্র্যাক করুন</span>
                </button>

                <a
                  href={buildStoreWhatsAppUrl(
                    `আসসালামু আলাইকুম, আমি এইমাত্র Wristify BD-তে অর্ডার করেছি। অর্ডার আইডি: ${confirmedOrder.orderId}, নাম: ${confirmedOrder.customerName}, মোট: ${formatBDT(confirmedOrder.grandTotal)}।`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-sm bg-[#1B7A43] text-white px-gutter-md py-2.5 font-label text-label-md hover:bg-[#156336] transition-colors"
                >
                  <WhatsAppIcon className="w-4 h-4 shrink-0" />
                  <span>WhatsApp-এ কনফার্মেশন পাঠান</span>
                </a>

                <button
                  type="button"
                  onClick={() => {
                    setConfirmedOrder(null);
                    onClose();
                  }}
                  className="inline-flex items-center justify-center rounded-sm border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface px-gutter-md py-2 font-label text-label-md hover:border-gold-accent transition-colors cursor-pointer"
                >
                  কালেকশনে ফিরে যান
                </button>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
