import { useEffect } from 'react';
import { WatchProduct, formatBDT } from '../data/watches';
import { buildStoreWhatsAppUrl } from '../types/orders';
import { ResilientImage } from './ResilientImage';
import { WhatsAppIcon } from './WhatsAppButton';

interface WatchDetailModalProps {
  watch: WatchProduct | null;
  onClose: () => void;
  onAddToBag: (id: string) => void;
}

export function WatchDetailModal({
  watch,
  onClose,
  onAddToBag,
}: WatchDetailModalProps) {
  useEffect(() => {
    if (!watch) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [watch, onClose]);

  if (!watch) return null;

  const specs = [
    { label: 'ক্যালিবার / মুভমেন্ট', value: watch.details.caliber },
    { label: 'কেস সাইজ', value: watch.details.caseSize },
    { label: 'ক্রিস্টাল', value: watch.details.crystal },
    { label: 'ওয়াটার রেজিস্ট্যান্স', value: watch.details.waterResistance },
    { label: 'কেস ম্যাটেরিয়াল', value: watch.details.caseMaterial },
    { label: 'স্ট্র্যাপ', value: watch.details.strap },
    { label: 'পাওয়ার রিজার্ভ', value: watch.details.powerReserve },
    { label: 'ওয়ারেন্টি', value: watch.details.warranty },
  ];

  const whatsappInquiryUrl = buildStoreWhatsAppUrl(
    `আসসালামু আলাইকুম, আমি Wristify BD-এর "${watch.name}" (${formatBDT(watch.price)}) ঘড়িটি সম্পর্কে জানতে চাই।`
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-gutter-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="watch-detail-title"
    >
      <div
        className="fixed inset-0 bg-light-on-surface/45 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-md bg-light-surface-container-lowest border border-light-outline-variant shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-gutter-md bg-light-surface-container-lowest border-b border-light-outline-variant px-gutter-lg py-gutter-md">
          <div className="flex flex-col gap-0.5 min-w-0">
            <span className="font-mono text-mono-sm text-light-secondary">
              {watch.spec}
            </span>
            <h2
              id="watch-detail-title"
              className="font-headline text-title-lg text-light-on-surface truncate"
            >
              {watch.name}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="বিস্তারিত বন্ধ করুন"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-accent shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <div className="p-gutter-lg grid grid-cols-1 md:grid-cols-12 gap-gutter-lg">
          <div className="md:col-span-5 flex flex-col gap-gutter-md">
            <div className="aspect-[4/3] rounded-DEFAULT overflow-hidden bg-light-surface-container-low border border-light-outline-variant">
              <ResilientImage
                src={watch.image}
                alt={watch.imageAlt}
                fallbackLabel={watch.name}
                className="w-full h-full object-cover"
              />
            </div>

            <div className="rounded-DEFAULT bg-light-surface-container-low p-gutter-md flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between gap-gutter-sm">
                <div className="flex flex-col">
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    অফিশিয়াল মূল্য
                  </span>
                  <span className="font-title text-title-lg text-light-primary tabular-nums">
                    {formatBDT(watch.price)}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onAddToBag(watch.id);
                    onClose();
                  }}
                  className="inline-flex items-center justify-center gap-gutter-sm rounded-sm bg-light-primary text-light-on-primary px-gutter-md py-2.5 font-label text-label-md whitespace-nowrap shrink-0 transition-colors duration-state-change ease-out hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-accent cursor-pointer"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    shopping_bag
                  </span>
                  <span>ব্যাগে যোগ করুন</span>
                </button>
              </div>

              <a
                href={whatsappInquiryUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 rounded-sm bg-[#1B7A43] text-white px-gutter-md py-2 font-label text-label-md whitespace-nowrap transition-colors hover:bg-[#156336]"
              >
                <WhatsAppIcon className="w-4 h-4 shrink-0" />
                <span>WhatsApp-এ জিজ্ঞাসা করুন</span>
              </a>
            </div>
          </div>

          <div className="md:col-span-7 flex flex-col gap-gutter-md">
            <p className="font-body text-body-md text-light-on-surface-variant">
              {watch.details.description}
            </p>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
              {specs.map((item) => (
                <div
                  key={item.label}
                  className="rounded-sm bg-light-surface-container-low px-gutter-md py-2.5 flex flex-col gap-0.5"
                >
                  <dt className="font-mono text-mono-sm text-light-on-surface-variant">
                    {item.label}
                  </dt>
                  <dd className="font-body text-body-sm font-semibold text-light-on-surface">
                    {item.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>
    </div>
  );
}
