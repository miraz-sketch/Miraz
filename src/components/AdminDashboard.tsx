import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { useEffect, useMemo, useState } from 'react';
import { formatBDT } from '../data/watches';
import { auth, googleProvider } from '../lib/firebase';
import {
  deleteAdminOrderInFirestore,
  normalizeBdPhone,
  subscribeAdminOrders,
  updateAdminOrderInFirestore,
} from '../lib/ordersService';
import {
  ORDER_STATUS_META,
  OrderRecord,
  OrderStatus,
  buildCustomerWhatsAppUrl,
} from '../types/orders';
import { WhatsAppIcon } from './WhatsAppButton';

interface AdminDashboardProps {
  onExit: () => void;
}

const ALL_STATUSES: OrderStatus[] = [
  'pending',
  'confirmed',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
];

function sanitizeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

function formatDateBn(iso: string): string {
  try {
    return new Date(iso).toLocaleString('bn-BD', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function AdminDashboard({ onExit }: AdminDashboardProps) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [ordersError, setOrdersError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');

  const [draftEdits, setDraftEdits] = useState<
    Record<string, { status: OrderStatus; courierNote: string }>
  >({});
  const [savingOrderId, setSavingOrderId] = useState<string | null>(null);
  const [savedNoticeId, setSavedNoticeId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      setOrdersError('');
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!authReady || !user) {
      setOrders([]);
      setLoadingOrders(false);
      return;
    }

    setLoadingOrders(true);
    setOrdersError('');
    const unsubscribe = subscribeAdminOrders(
      (list) => {
        setOrders(list);
        setLoadingOrders(false);
        setDraftEdits((prev) => {
          const next = { ...prev };
          for (const order of list) {
            if (!next[order.orderId]) {
              next[order.orderId] = {
                status: order.status,
                courierNote: order.courierNote || '',
              };
            }
          }
          return next;
        });
      },
      (errMessage) => {
        setLoadingOrders(false);
        setOrdersError(errMessage);
      }
    );

    return () => unsubscribe();
  }, [authReady, user]);

  const handleGoogleSignIn = async () => {
    setAuthError('');
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (!message.includes('popup-closed-by-user')) {
        setAuthError('Google সাইন-ইন সম্পন্ন করা যায়নি। পপআপ অনুমতি দিয়ে আবার চেষ্টা করুন।');
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    setOrders([]);
    setDraftEdits({});
  };

  const handleSaveOrder = async (order: OrderRecord) => {
    const draft = draftEdits[order.orderId];
    if (!draft) return;

    const trackingKey =
      order.trackingKey || `${order.orderId}_${normalizeBdPhone(order.customerPhone)}`;

    setSavingOrderId(order.orderId);
    setOrdersError('');
    try {
      await updateAdminOrderInFirestore(
        order.orderId,
        trackingKey,
        draft.status,
        draft.courierNote
      );
      setSavedNoticeId(order.orderId);
      setTimeout(() => {
        setSavedNoticeId((current) => (current === order.orderId ? null : current));
      }, 2000);
    } catch {
      setOrdersError('অর্ডার আপডেট সংরক্ষণ করা যায়নি। অ্যাডমিন অনুমতি যাচাই করুন।');
    } finally {
      setSavingOrderId(null);
    }
  };

  const handleDeleteOrder = async (order: OrderRecord) => {
    const trackingKey =
      order.trackingKey || `${order.orderId}_${normalizeBdPhone(order.customerPhone)}`;

    setOrdersError('');
    try {
      await deleteAdminOrderInFirestore(order.orderId, trackingKey);
      setConfirmDeleteId(null);
    } catch {
      setOrdersError('অর্ডার মুছে ফেলা যায়নি।');
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Order ID',
      'Date',
      'Customer Name',
      'Phone',
      'Address',
      'Zone',
      'Payment',
      'Trx ID',
      'Items',
      'Total (BDT)',
      'Status',
      'Courier Note',
    ];
    const rows = filteredOrders.map((o) => [
      sanitizeCsvCell(o.orderId),
      sanitizeCsvCell(o.createdAt),
      sanitizeCsvCell(o.customerName),
      sanitizeCsvCell(o.customerPhone),
      sanitizeCsvCell(o.customerAddress),
      sanitizeCsvCell(o.deliveryZone === 'dhaka' ? 'Dhaka' : 'Outside Dhaka'),
      sanitizeCsvCell(o.paymentMethod === 'cod' ? 'COD' : 'bKash/Nagad'),
      sanitizeCsvCell(o.paymentTrxId),
      sanitizeCsvCell(o.items.map((i) => `${i.name} x${i.qty}`).join(' | ')),
      sanitizeCsvCell(o.grandTotal),
      sanitizeCsvCell(o.status),
      sanitizeCsvCell(o.courierNote),
    ]);

    const csvContent =
      '\uFEFF' +
      [headers.map(sanitizeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `wristify-bd-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      if (statusFilter !== 'all' && order.status !== statusFilter) return false;
      if (!q) return true;
      return (
        order.orderId.toLowerCase().includes(q) ||
        order.customerName.toLowerCase().includes(q) ||
        order.customerPhone.toLowerCase().includes(q) ||
        order.customerAddress.toLowerCase().includes(q)
      );
    });
  }, [orders, searchQuery, statusFilter]);

  const metrics = useMemo(() => {
    const totalCount = orders.length;
    const pendingCount = orders.filter(
      (o) => o.status === 'pending' || o.status === 'confirmed' || o.status === 'processing'
    ).length;
    const deliveredCount = orders.filter((o) => o.status === 'delivered').length;
    const revenue = orders
      .filter((o) => o.status !== 'cancelled')
      .reduce((sum, o) => sum + o.grandTotal, 0);
    return { totalCount, pendingCount, deliveredCount, revenue };
  }, [orders]);

  // --- Sign-In Gate ---
  if (!user) {
    return (
      <div className="min-h-screen bg-light-surface text-light-on-surface flex flex-col">
        <header className="bg-light-surface border-b border-light-outline-variant">
          <div className="max-w-7xl mx-auto px-gutter-md lg:px-page-margin py-gutter-md flex items-center justify-between gap-gutter-lg">
            <div className="flex items-center gap-gutter-sm text-light-primary whitespace-nowrap shrink-0">
              <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                watch
              </span>
              <span className="font-headline text-title-lg tracking-tight">Wristify BD</span>
            </div>

            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-2 rounded-sm border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface px-gutter-md py-2 font-label text-label-md whitespace-nowrap shrink-0 hover:border-gold-accent transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                arrow_back
              </span>
              <span>স্টোরে ফিরে যান</span>
            </button>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center px-gutter-md py-section-md">
          <div className="w-full max-w-md rounded-DEFAULT bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-light-secondary">
                Wristify BD অর্ডার ম্যানেজমেন্ট
              </span>
              <h1 className="font-headline text-headline-md text-light-on-surface">
                {authReady ? 'অ্যাডমিন লগইন' : 'যাচাই করা হচ্ছে...'}
              </h1>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                সকল ক্লাউড অর্ডার দেখা, ডেলিভারি স্ট্যাটাস আপডেট এবং কুরিয়ার ট্র্যাকিং পরিচালনার জন্য অনুমোদিত অ্যাডমিন Google অ্যাকাউন্ট দিয়ে সাইন-ইন করুন।
              </p>
            </div>

            {authError && (
              <div
                role="alert"
                className="rounded-sm bg-light-error-container text-light-on-error-container px-gutter-md py-2.5 font-body text-body-sm"
              >
                {authError}
              </div>
            )}

            {authReady && (
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={signingIn}
                className="w-full inline-flex items-center justify-center gap-3 rounded-sm bg-light-primary text-light-on-primary px-gutter-lg py-3 font-label text-label-lg hover:bg-light-primary-container disabled:opacity-60 transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  admin_panel_settings
                </span>
                <span>{signingIn ? 'সাইন-ইন হচ্ছে...' : 'Google দিয়ে অ্যাডমিন লগইন'}</span>
              </button>
            )}
          </div>
        </main>
      </div>
    );
  }

  // --- Authenticated Admin Order Management Dashboard ---
  return (
    <div className="min-h-screen bg-light-surface-container-low text-light-on-surface flex flex-col">
      <header className="sticky top-0 z-30 bg-light-surface border-b border-light-outline-variant">
        <div className="max-w-7xl mx-auto px-gutter-md lg:px-page-margin py-gutter-md flex items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <span className="material-symbols-outlined text-headline-md text-light-primary" aria-hidden="true">
              watch
            </span>
            <span className="font-headline text-title-lg text-light-primary whitespace-nowrap">
              Wristify BD
            </span>
            <span aria-hidden="true" className="text-light-outline-variant hidden sm:inline">
              /
            </span>
            <span className="font-body text-body-md text-light-on-surface-variant truncate hidden sm:inline">
              অর্ডার ম্যানেজমেন্ট ({user.email})
            </span>
          </div>

          <div className="flex items-center gap-gutter-sm shrink-0">
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 rounded-sm border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface px-3 py-2 font-label text-label-md whitespace-nowrap hover:border-gold-accent transition-colors cursor-pointer"
            >
              <span>স্টোরফ্রন্ট</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-sm bg-light-primary text-light-on-primary px-3 py-2 font-label text-label-md whitespace-nowrap hover:bg-light-primary-container transition-colors cursor-pointer"
            >
              <span>লগআউট</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-gutter-md lg:px-page-margin py-gutter-xl flex flex-col gap-gutter-lg">
        {/* 4-Column KPI Strip */}
        <section
          aria-label="অর্ডার সারসংক্ষেপ"
          className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md"
        >
          <div className="rounded-DEFAULT bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-1">
            <span className="font-body text-body-sm text-light-on-surface-variant">মোট অর্ডার</span>
            <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
              {metrics.totalCount.toLocaleString('bn-BD')}
            </span>
          </div>
          <div className="rounded-DEFAULT bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-1">
            <span className="font-body text-body-sm text-light-on-surface-variant">চলমান অর্ডার</span>
            <span className="font-headline text-headline-md text-light-secondary tabular-nums">
              {metrics.pendingCount.toLocaleString('bn-BD')}
            </span>
          </div>
          <div className="rounded-DEFAULT bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-1">
            <span className="font-body text-body-sm text-light-on-surface-variant">ডেলিভারি সম্পন্ন</span>
            <span className="font-headline text-headline-md text-success tabular-nums">
              {metrics.deliveredCount.toLocaleString('bn-BD')}
            </span>
          </div>
          <div className="rounded-DEFAULT bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-1">
            <span className="font-body text-body-sm text-light-on-surface-variant">মোট বিক্রি (বাতিল বাদে)</span>
            <span className="font-headline text-headline-md text-light-primary tabular-nums">
              {formatBDT(metrics.revenue)}
            </span>
          </div>
        </section>

        {/* Toolbar: Search, Filter, CSV Export */}
        <section className="rounded-DEFAULT bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-md">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-gutter-sm">
            <div className="relative flex-1 max-w-md">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="অর্ডার আইডি, গ্রাহকের নাম বা মোবাইল নম্বর খুঁজুন..."
                aria-label="অর্ডার খুঁজুন"
                className="w-full rounded-sm border border-light-outline-variant bg-light-surface px-gutter-md py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
              />
            </div>

            <div className="flex flex-wrap items-center gap-gutter-sm">
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={filteredOrders.length === 0}
                className="inline-flex items-center gap-1.5 rounded-sm border border-light-outline-variant bg-light-surface px-3 py-2 font-label text-label-md text-light-on-surface whitespace-nowrap hover:border-gold-accent disabled:opacity-50 transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  download
                </span>
                <span>CSV ডাউনলোড</span>
              </button>
            </div>
          </div>

          <div
            className="flex flex-wrap items-center gap-1.5 pt-gutter-sm border-t border-light-outline-variant"
            role="group"
            aria-label="স্ট্যাটাস অনুযায়ী ফিল্টার"
          >
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1.5 rounded-sm font-label text-label-sm whitespace-nowrap transition-colors cursor-pointer ${
                statusFilter === 'all'
                  ? 'bg-light-primary text-light-on-primary'
                  : 'bg-light-surface-container-low text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              সব ({orders.length.toLocaleString('bn-BD')})
            </button>
            {ALL_STATUSES.map((st) => {
              const count = orders.filter((o) => o.status === st).length;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-sm font-label text-label-sm whitespace-nowrap transition-colors cursor-pointer ${
                    statusFilter === st
                      ? 'bg-light-primary text-light-on-primary'
                      : 'bg-light-surface-container-low text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  {ORDER_STATUS_META[st].label} ({count.toLocaleString('bn-BD')})
                </button>
              );
            })}
          </div>
        </section>

        {ordersError && (
          <div
            role="alert"
            className="rounded-sm bg-light-error-container text-light-on-error-container px-gutter-md py-3 font-body text-body-sm"
          >
            {ordersError}
          </div>
        )}

        {/* Orders List */}
        {loadingOrders && orders.length === 0 ? (
          <div className="rounded-DEFAULT bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant">
            অর্ডার তালিকা লোড হচ্ছে...
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="rounded-DEFAULT bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl flex flex-col items-center gap-gutter-sm text-center">
            <span className="material-symbols-outlined text-headline-lg text-light-outline" aria-hidden="true">
              inventory_2
            </span>
            <p className="font-title text-title-md text-light-on-surface">
              কোনো অর্ডার পাওয়া যায়নি
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant max-w-md">
              স্টোরফ্রন্ট থেকে নতুন অর্ডার এলে তা রিয়েল-টাইমে এখানে দেখা যাবে।
            </p>
            <button
              type="button"
              onClick={onExit}
              className="mt-2 inline-flex items-center rounded-sm bg-light-primary text-light-on-primary px-gutter-md py-2 font-label text-label-md hover:bg-light-primary-container transition-colors cursor-pointer"
            >
              স্টোরফ্রন্ট দেখুন
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-gutter-md">
            {filteredOrders.map((order) => {
              const draft = draftEdits[order.orderId] || {
                status: order.status,
                courierNote: order.courierNote,
              };
              const hasChanges =
                draft.status !== order.status || draft.courierNote !== order.courierNote;
              const isSaving = savingOrderId === order.orderId;
              const isSaved = savedNoticeId === order.orderId;

              const whatsappUpdateUrl = buildCustomerWhatsAppUrl(
                order.customerPhone,
                `আসসালামু আলাইকুম ${order.customerName}, আপনার Wristify BD অর্ডার (${order.orderId}) এর বর্তমান অবস্থা: ${ORDER_STATUS_META[draft.status].label}।${draft.courierNote ? ` নোট: ${draft.courierNote}` : ''} সর্বমোট: ${formatBDT(order.grandTotal)}।`
              );

              return (
                <article
                  key={order.orderId}
                  className="rounded-DEFAULT bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md"
                >
                  <div className="flex flex-wrap items-start justify-between gap-gutter-md pb-gutter-sm border-b border-light-outline-variant">
                    <div className="flex flex-col gap-0.5">
                      <div className="flex flex-wrap items-center gap-2 text-body-sm text-light-on-surface-variant">
                        <span className="font-title text-title-md text-light-primary tabular-nums">
                          {order.orderId}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatDateBn(order.createdAt)}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {order.paymentMethod === 'cod' ? 'ক্যাশ অন ডেলিভারি' : 'বিকাশ / নগদ'}
                          {order.paymentTrxId ? ` (${order.paymentTrxId})` : ''}
                        </span>
                      </div>
                      <p className="font-body text-body-md text-light-on-surface font-semibold">
                        {order.customerName} — {order.customerPhone}
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {order.customerAddress || 'ঠিকানা উল্লেখ করা হয়নি'} ·{' '}
                        {order.deliveryZone === 'dhaka' ? 'ঢাকার ভেতরে (ফ্রি)' : 'ঢাকার বাইরে (৳১৫০)'}
                      </p>
                    </div>

                    <div className="flex flex-col items-end gap-1">
                      <span className="font-title text-title-lg text-light-primary tabular-nums">
                        {formatBDT(order.grandTotal)}
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-variant">
                        {ORDER_STATUS_META[order.status].label}
                      </span>
                    </div>
                  </div>

                  {/* Ordered Watches */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-body-sm text-light-on-surface">
                    {order.items.map((item) => (
                      <span key={item.id} className="tabular-nums">
                        <strong>{item.name}</strong> × {item.qty.toLocaleString('bn-BD')} ({formatBDT(item.price * item.qty)})
                      </span>
                    ))}
                  </div>

                  {/* Controls: Status, Courier Note, Save, WhatsApp Customer, Delete */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-sm items-end pt-gutter-sm border-t border-light-outline-variant">
                    <div className="lg:col-span-3 flex flex-col gap-1">
                      <label
                        htmlFor={`status-${order.orderId}`}
                        className="font-label text-label-sm text-light-on-surface-variant"
                      >
                        অর্ডার স্ট্যাটাস
                      </label>
                      <select
                        id={`status-${order.orderId}`}
                        value={draft.status}
                        onChange={(e) =>
                          setDraftEdits((prev) => ({
                            ...prev,
                            [order.orderId]: {
                              ...draft,
                              status: e.target.value as OrderStatus,
                            },
                          }))
                        }
                        className="rounded-sm border border-light-outline-variant bg-light-surface px-3 py-2 font-body text-body-sm text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                      >
                        {ALL_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {ORDER_STATUS_META[st].label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="lg:col-span-5 flex flex-col gap-1">
                      <label
                        htmlFor={`note-${order.orderId}`}
                        className="font-label text-label-sm text-light-on-surface-variant"
                      >
                        কুরিয়ার / ট্র্যাকিং নোট (যেমন: Steadfast ID বা রাইডার ফোন)
                      </label>
                      <input
                        id={`note-${order.orderId}`}
                        type="text"
                        value={draft.courierNote}
                        onChange={(e) =>
                          setDraftEdits((prev) => ({
                            ...prev,
                            [order.orderId]: {
                              ...draft,
                              courierNote: e.target.value,
                            },
                          }))
                        }
                        placeholder="কনসাইনমেন্ট নম্বর বা ডেলিভারি আপডেট লিখুন..."
                        className="rounded-sm border border-light-outline-variant bg-light-surface px-3 py-2 font-body text-body-sm text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                      />
                    </div>

                    <div className="lg:col-span-4 flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => handleSaveOrder(order)}
                        disabled={isSaving || !hasChanges}
                        className="inline-flex items-center justify-center rounded-sm bg-light-primary text-light-on-primary px-4 py-2 font-label text-label-md whitespace-nowrap hover:bg-light-primary-container disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        {isSaving ? 'সেভ হচ্ছে...' : isSaved ? 'সেভ হয়েছে' : 'আপডেট করুন'}
                      </button>

                      <a
                        href={whatsappUpdateUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="গ্রাহককে WhatsApp আপডেট পাঠান"
                        className="inline-flex items-center gap-1.5 rounded-sm bg-[#1B7A43] text-white px-3 py-2 font-label text-label-md whitespace-nowrap hover:bg-[#156336] transition-colors"
                      >
                        <WhatsAppIcon className="w-4 h-4 shrink-0" />
                        <span>আপডেট পাঠান</span>
                      </a>

                      {confirmDeleteId === order.orderId ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteOrder(order)}
                          className="inline-flex items-center rounded-sm bg-light-error text-light-on-error px-3 py-2 font-label text-label-sm whitespace-nowrap cursor-pointer"
                        >
                          নিশ্চিত মুছুন
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(order.orderId)}
                          aria-label={`${order.orderId} মুছে ফেলুন`}
                          className="inline-flex items-center justify-center w-9 h-9 rounded-sm border border-light-outline-variant text-light-on-surface-variant hover:text-light-error hover:border-light-error transition-colors cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                            delete
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
