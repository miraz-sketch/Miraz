import { useEffect, useMemo, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { BagDrawer, BagItem } from './components/BagDrawer';
import { Header } from './components/Header';
import { OrderTrackerModal } from './components/OrderTrackerModal';
import { ResilientImage } from './components/ResilientImage';
import { WatchDetailModal } from './components/WatchDetailModal';
import { FloatingWhatsAppButton, WhatsAppIcon } from './components/WhatsAppButton';
import {
  ATELIER_IMAGE_URL,
  FILTER_OPTIONS,
  FilterCategory,
  HERO_IMAGE_URL,
  WATCH_CATALOG,
  WatchProduct,
  formatBDT,
} from './data/watches';
import { buildStoreWhatsAppUrl } from './types/orders';

const STORAGE_KEY = 'wristify_bd_bag_v1';

const WARRANTY_PILLARS = [
  {
    icon: 'local_shipping',
    title: 'ঢাকায় সেম-ডে ডেলিভারি',
    description:
      'ঢাকার ভেতরে ফ্রি কুরিয়ার; ৪৮ ঘণ্টায় সারা দেশে ক্যাশ অন ডেলিভারি।',
  },
  {
    icon: 'verified_user',
    title: '২ বছরের মুভমেন্ট ওয়ারেন্টি',
    description:
      'আমাদের বনানী সার্ভিস লাউঞ্জে সম্পূর্ণ মেকানিক্যাল ও ব্যাটারি কভারেজ।',
  },
  {
    icon: 'sync_alt',
    title: '৭ দিনের সহজ এক্সচেঞ্জ',
    description:
      'ডেলিভারির সময় দেখে নেওয়ার সুবিধা ও ৭ দিনের মধ্যে সহজে মডেল পরিবর্তনের সুযোগ।',
  },
];

function loadInitialBag(): BagItem[] {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (item): item is BagItem =>
            typeof item?.id === 'string' && typeof item?.qty === 'number' && item.qty > 0
        );
      }
    }
  } catch {
    // Fallback to default seed item
  }
  return [{ id: 'dhaka-emerald', qty: 1 }];
}

export default function App() {
  const [view, setView] = useState<'store' | 'admin'>('store');
  const [bag, setBag] = useState<BagItem[]>(loadInitialBag);
  const [isBagOpen, setIsBagOpen] = useState(false);
  const [isTrackerOpen, setIsTrackerOpen] = useState(false);
  const [trackerSeed, setTrackerSeed] = useState<{ orderId: string; phone: string }>({
    orderId: '',
    phone: '',
  });
  const [activeFilter, setActiveFilter] = useState<FilterCategory>('all');
  const [selectedWatch, setSelectedWatch] = useState<WatchProduct | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(bag));
    } catch {
      // Ignore storage quota errors
    }
  }, [bag]);

  const totalQty = useMemo(
    () => bag.reduce((sum, item) => sum + item.qty, 0),
    [bag]
  );

  const filteredWatches = useMemo(() => {
    if (activeFilter === 'all') return WATCH_CATALOG;
    return WATCH_CATALOG.filter((watch) =>
      watch.categories.includes(activeFilter)
    );
  }, [activeFilter]);

  const addWatchToBag = (id: string) => {
    setBag((prev) => {
      const existing = prev.find((item) => item.id === id);
      if (existing) {
        return prev.map((item) =>
          item.id === id ? { ...item, qty: item.qty + 1 } : item
        );
      }
      return [...prev, { id, qty: 1 }];
    });
    setIsBagOpen(true);
  };

  const updateQty = (id: string, delta: number) => {
    setBag((prev) =>
      prev
        .map((item) =>
          item.id === id ? { ...item, qty: item.qty + delta } : item
        )
        .filter((item) => item.qty > 0)
    );
  };

  const clearBag = () => {
    setBag([]);
  };

  const openOrderTracker = (orderId = '', phone = '') => {
    setTrackerSeed({ orderId, phone });
    setIsTrackerOpen(true);
  };

  if (view === 'admin') {
    return <AdminDashboard onExit={() => setView('store')} />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-light-surface text-light-on-surface">
      <Header
        totalQty={totalQty}
        onOpenBag={() => setIsBagOpen(true)}
        onOpenTracker={() => openOrderTracker()}
      />

      <main className="flex-1">
        {/* Hero Section */}
        <section className="py-section-md lg:py-section-lg border-b border-light-outline-variant">
          <div className="max-w-7xl mx-auto px-gutter-md lg:px-page-margin grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
            <div className="lg:col-span-6 flex flex-col gap-gutter-lg">
              <div>
                <span className="inline-flex items-center rounded-sm bg-light-secondary-container text-light-on-secondary-container px-gutter-sm py-1 font-label text-label-sm">
                  ঢাকা হেরিটেজ এডিশন ২০২৬
                </span>
              </div>

              <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-light-on-surface text-balance">
                সময়ের আভিজাত্য, বাংলাদেশের প্রতিটি হাতের জন্য।
              </h1>

              <p className="font-body text-body-lg text-light-on-surface-variant max-w-prose text-pretty">
                Wristify BD-এর সংগ্রহে থাকা স্যাফায়ার-ক্রিস্টাল অটোমেটিক ও ক্রোনোগ্রাফ ঘড়ি—ঢাকা আতেলিয়ারে নিখুঁতভাবে পরীক্ষিত এবং সারা দেশে ক্যাশ অন ডেলিভারি সুবিধা।
              </p>

              <div className="flex flex-wrap items-center gap-gutter-md">
                <a
                  href="#collection"
                  className="inline-flex items-center justify-center gap-gutter-sm rounded-sm bg-light-primary text-light-on-primary px-gutter-lg py-3 font-label text-label-lg whitespace-nowrap shrink-0 transition-colors duration-state-change ease-out hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-accent focus-visible:ring-offset-2"
                >
                  কালেকশন দেখুন
                </a>

                <button
                  type="button"
                  onClick={() => addWatchToBag('dhaka-emerald')}
                  className="inline-flex items-center justify-center gap-gutter-sm rounded-sm border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface px-gutter-lg py-3 font-label text-label-lg whitespace-nowrap shrink-0 transition-colors duration-state-change ease-out hover:bg-light-surface-container-low hover:border-gold-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-accent cursor-pointer"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    shopping_bag
                  </span>
                  <span>ফ্ল্যাগশিপ অর্ডার — ৳২২,৯০০</span>
                </button>
              </div>

              <dl className="grid grid-cols-3 gap-gutter-md pt-gutter-lg border-t border-light-outline-variant">
                <div className="flex flex-col gap-gutter-xs">
                  <dt className="font-mono text-mono-sm text-light-on-surface-variant">ক্রিস্টাল</dt>
                  <dd className="font-title text-title-md text-light-on-surface">ডোমড স্যাফায়ার</dd>
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <dt className="font-mono text-mono-sm text-light-on-surface-variant">ওয়ারেন্টি</dt>
                  <dd className="font-title text-title-md text-light-on-surface">২ বছরের অফিশিয়াল</dd>
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <dt className="font-mono text-mono-sm text-light-on-surface-variant">ডেলিভারি</dt>
                  <dd className="font-title text-title-md text-light-on-surface">ঢাকায় সেম-ডে</dd>
                </div>
              </dl>
            </div>

            <div className="lg:col-span-6">
              <div className="rounded-md overflow-hidden bg-light-surface-container-low border border-light-outline-variant">
                <ResilientImage
                  src={HERO_IMAGE_URL}
                  alt="Wristify BD ঢাকা এমারেল্ড অটোমেটিক হাতঘড়ি"
                  fallbackLabel="Wristify BD — ঢাকা এমারেল্ড অটোমেটিক"
                  className="w-full aspect-[4/3] object-cover"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Curated Collection Section */}
        <section
          id="collection"
          className="py-section-md lg:py-section-lg bg-light-surface-container-low border-b border-light-outline-variant"
        >
          <div className="max-w-7xl mx-auto px-gutter-md lg:px-page-margin flex flex-col gap-gutter-xl">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-lg">
              <div className="flex flex-col gap-gutter-xs max-w-prose">
                <h2 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-light-on-surface text-balance">
                  সিগনেচার কালেকশন
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                  ৬৪টি জেলায় দ্রুত ডেলিভারির জন্য প্রস্তুত সীমিত সংস্করণের মেকানিক্যাল ও ক্রোনোগ্রাফ ঘড়ি।
                </p>
              </div>

              {/* Filter Chips */}
              <div
                className="flex flex-wrap items-center gap-gutter-sm"
                role="group"
                aria-label="মুভমেন্ট অনুযায়ী ঘড়ি ফিল্টার করুন"
              >
                {FILTER_OPTIONS.map((option) => {
                  const isActive = activeFilter === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setActiveFilter(option.value)}
                      className={
                        isActive
                          ? 'inline-flex items-center gap-gutter-xs rounded-full bg-light-primary text-light-on-primary px-gutter-md py-2 font-label text-label-md whitespace-nowrap shrink-0 transition-colors duration-state-change ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-accent cursor-pointer'
                          : 'inline-flex items-center gap-gutter-xs rounded-full border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant px-gutter-md py-2 font-label text-label-md whitespace-nowrap shrink-0 transition-colors duration-state-change ease-out hover:border-light-primary hover:text-light-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-accent cursor-pointer'
                      }
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Watch Product Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg items-stretch">
              {filteredWatches.map((watch) => (
                <article
                  key={watch.id}
                  className="h-full rounded-DEFAULT bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden flex flex-col justify-between transition-all duration-state-change ease-out hover:border-gold-accent hover:-translate-y-0.5"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedWatch(watch)}
                    aria-label={`${watch.name} — বিস্তারিত দেখুন`}
                    className="aspect-[4/3] bg-light-surface-container-low overflow-hidden block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-accent cursor-pointer"
                  >
                    <ResilientImage
                      src={watch.image}
                      alt={watch.imageAlt}
                      fallbackLabel={watch.name}
                      className="w-full h-full object-cover transition-transform duration-surface-enter hover:scale-[1.02]"
                    />
                  </button>

                  <div className="p-gutter-lg flex flex-col gap-gutter-md flex-1 justify-between">
                    <header className="flex flex-col gap-gutter-xs">
                      <span className="font-mono text-mono-sm text-light-secondary">
                        {watch.spec}
                      </span>
                      <h3 className="font-title text-title-md text-light-on-surface">
                        <button
                          type="button"
                          onClick={() => setSelectedWatch(watch)}
                          className="text-left hover:text-light-primary focus-visible:outline-none focus-visible:underline cursor-pointer"
                        >
                          {watch.name}
                        </button>
                      </h3>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {watch.summary}
                      </p>
                    </header>

                    <footer className="flex items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
                      <span className="font-title text-title-md text-light-primary tabular-nums">
                        {formatBDT(watch.price)}
                      </span>
                      <button
                        type="button"
                        onClick={() => addWatchToBag(watch.id)}
                        className="inline-flex items-center justify-center rounded-sm bg-light-primary text-light-on-primary px-gutter-md py-2 font-label text-label-md whitespace-nowrap shrink-0 transition-colors duration-state-change ease-out hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-accent cursor-pointer"
                      >
                        ব্যাগে যোগ করুন
                      </button>
                    </footer>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Craftsmanship & Atelier Section */}
        <section
          id="craftsmanship"
          className="py-section-md lg:py-section-lg border-b border-light-outline-variant"
        >
          <div className="max-w-7xl mx-auto px-gutter-md lg:px-page-margin grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
            <div className="lg:col-span-6">
              <div className="rounded-md overflow-hidden bg-light-surface-container-low border border-light-outline-variant">
                <ResilientImage
                  src={ATELIER_IMAGE_URL}
                  alt="Wristify BD ঢাকা ওয়ার্কবেঞ্চে ওয়াচমেকার ঘড়ির মুভমেন্ট পরীক্ষা করছেন"
                  fallbackLabel="ঢাকা হরোলজিক্যাল আতেলিয়ার"
                  className="w-full aspect-[4/3] object-cover"
                />
              </div>
            </div>

            <div className="lg:col-span-6 flex flex-col gap-gutter-lg">
              <div className="flex flex-col gap-gutter-sm">
                <span className="font-mono text-mono-sm text-light-secondary">
                  ঢাকা হরোলজিক্যাল আতেলিয়ার
                </span>
                <h2 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-light-on-surface text-balance">
                  হাতে পৌঁছানোর আগেই প্রতিটি ঘড়ি নিখুঁতভাবে পরীক্ষিত ও রেগুলেটেড।
                </h2>
                <p className="font-body text-body-lg text-light-on-surface-variant max-w-prose text-pretty">
                  Wristify BD-এর প্রতিটি ঘড়ি আমাদের ঢাকার নিজস্ব ওয়াচমেকার দ্বারা সিরিয়াল নম্বরসহ পরীক্ষা করা হয়। দীর্ঘস্থায়ী ব্যবহারের জন্য আমরা স্যাফায়ার গ্লাসের সাথে বিশ্বস্ত জাপানিজ ও সুইস মুভমেন্ট যুক্ত করেছি।
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <div className="rounded-DEFAULT bg-light-surface-container-low p-gutter-md flex flex-col gap-gutter-xs">
                  <span className="font-title text-title-md text-light-on-surface">
                    ৩১৬এল সার্জিক্যাল স্টিল
                  </span>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    ঢাকার আর্দ্র আবহাওয়ায় মরিচা-প্রতিরোধী ও টেকসই কেস।
                  </p>
                </div>
                <div className="rounded-DEFAULT bg-light-surface-container-low p-gutter-md flex flex-col gap-gutter-xs">
                  <span className="font-title text-title-md text-light-on-surface">
                    ৪৮ ঘণ্টার অ্যাকিউরেসি চেক
                  </span>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    ডিসপ্যাচের আগে প্রতিটি মেকানিক্যাল ক্যালিবার তিনটি পজিশনে সময় পরীক্ষা করা হয়।
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Warranty & Delivery Assurance */}
        <section id="warranty" className="py-section-md bg-light-surface-container-low">
          <div className="max-w-7xl mx-auto px-gutter-md lg:px-page-margin grid grid-cols-1 md:grid-cols-3 gap-gutter-lg items-stretch">
            {WARRANTY_PILLARS.map((pillar) => (
              <article
                key={pillar.title}
                className="h-full rounded-DEFAULT bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-sm"
              >
                <span
                  className="material-symbols-outlined text-headline-md text-light-secondary"
                  aria-hidden="true"
                >
                  {pillar.icon}
                </span>
                <header className="flex flex-col gap-gutter-xs">
                  <h3 className="font-title text-title-md text-light-on-surface">
                    {pillar.title}
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {pillar.description}
                  </p>
                </header>
              </article>
            ))}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer id="showroom" className="bg-light-primary text-light-on-primary py-section-md">
        <div className="max-w-7xl mx-auto px-gutter-md lg:px-page-margin grid grid-cols-1 md:grid-cols-3 gap-gutter-xl">
          <div className="flex flex-col gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                watch
              </span>
              <span className="font-headline text-title-lg">Wristify BD</span>
            </div>
            <p className="font-body text-body-sm text-light-on-primary-container max-w-xs">
              বাংলাদেশের আভিজাত্যপূর্ণ ক্লাসিক ও লাক্সারি ঘড়ির নির্ভরযোগ্য ঠিকানা। আসল কারুকার্য ও স্বচ্ছ মূল্য।
            </p>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <h3 className="font-title text-title-md text-light-on-primary">বনানী শোরুম</h3>
            <p className="font-body text-body-sm text-light-on-primary-container">
              রোড ১১, ব্লক এফ, বনানী, ঢাকা ১২১৩
            </p>
            <p className="font-body text-body-sm text-light-on-primary-container">
              প্রতিদিন খোলা: সকাল ১১টা – রাত ৯টা
            </p>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <h3 className="font-title text-title-md text-light-on-primary">সরাসরি যোগাযোগ</h3>
            <p className="font-body text-body-sm text-light-on-primary-container tabular-nums">
              +880 1711-004820
            </p>
            <p className="font-body text-body-sm text-light-on-primary-container">
              orders@wristifybd.com
            </p>
            <a
              href={buildStoreWhatsAppUrl('আসসালামু আলাইকুম, আমি Wristify BD থেকে ঘড়ি সম্পর্কে জানতে চাই।')}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-flex items-center gap-2 font-label text-label-md text-light-on-primary hover:underline w-fit"
            >
              <WhatsAppIcon className="w-4 h-4 shrink-0" />
              <span>WhatsApp-এ মেসেজ করুন</span>
            </a>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-gutter-md lg:px-page-margin mt-gutter-xl pt-gutter-md border-t border-light-primary-container flex flex-wrap items-center justify-between gap-gutter-md text-body-sm text-light-on-primary-container">
          <span>© ২০২৬ Wristify BD — সর্বস্বত্ব সংরক্ষিত</span>
          <div className="flex items-center gap-gutter-lg">
            <button
              type="button"
              onClick={() => openOrderTracker()}
              className="hover:text-light-on-primary transition-colors cursor-pointer"
            >
              অর্ডার ট্র্যাক করুন
            </button>
            <button
              type="button"
              onClick={() => setView('admin')}
              className="hover:text-light-on-primary transition-colors cursor-pointer"
            >
              অ্যাডমিন প্যানেল
            </button>
          </div>
        </div>
      </footer>

      <FloatingWhatsAppButton />

      <WatchDetailModal
        watch={selectedWatch}
        onClose={() => setSelectedWatch(null)}
        onAddToBag={addWatchToBag}
      />

      <OrderTrackerModal
        isOpen={isTrackerOpen}
        initialOrderId={trackerSeed.orderId}
        initialPhone={trackerSeed.phone}
        onClose={() => setIsTrackerOpen(false)}
      />

      <BagDrawer
        isOpen={isBagOpen}
        bag={bag}
        onClose={() => setIsBagOpen(false)}
        onUpdateQty={updateQty}
        onClearBag={clearBag}
        onTrackOrder={(orderId, phone) => openOrderTracker(orderId, phone)}
      />
    </div>
  );
}
