interface HeaderProps {
  totalQty: number;
  onOpenBag: () => void;
  onOpenTracker: () => void;
}

const NAV_LINKS = [
  { href: '#collection', label: 'কালেকশন' },
  { href: '#craftsmanship', label: 'কারুকার্য' },
  { href: '#warranty', label: 'ওয়ারেন্টি' },
  { href: '#showroom', label: 'শোরুম' },
];

export function Header({ totalQty, onOpenBag, onOpenTracker }: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-light-surface border-b border-light-outline-variant">
      <div className="max-w-7xl mx-auto px-gutter-md lg:px-page-margin py-gutter-md flex items-center justify-between gap-gutter-lg">
        <a
          href="#"
          className="flex items-center gap-gutter-sm text-light-primary whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-accent rounded-sm"
        >
          <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
            watch
          </span>
          <span className="font-headline text-title-lg tracking-tight">Wristify BD</span>
        </a>

        <nav aria-label="Primary" className="hidden md:flex items-center gap-gutter-xl">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="font-label text-label-lg text-light-on-surface-variant hover:text-light-primary transition-colors duration-state-change ease-out whitespace-nowrap shrink-0"
            >
              {link.label}
            </a>
          ))}
          <button
            type="button"
            onClick={onOpenTracker}
            className="font-label text-label-lg text-light-on-surface-variant hover:text-light-primary transition-colors duration-state-change ease-out whitespace-nowrap shrink-0 cursor-pointer"
          >
            অর্ডার ট্র্যাক
          </button>
        </nav>

        <div className="flex items-center gap-gutter-sm shrink-0">
          <button
            id="open-bag-btn"
            type="button"
            onClick={onOpenBag}
            aria-label="শপিং ব্যাগ খুলুন"
            className="inline-flex items-center justify-center gap-gutter-sm rounded-sm border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface px-gutter-md py-2 font-label text-label-md whitespace-nowrap shrink-0 transition-colors duration-state-change ease-out hover:bg-light-surface-container-low hover:border-gold-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-accent cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              shopping_bag
            </span>
            <span>ব্যাগ</span>
            {totalQty > 0 && (
              <span
                role="status"
                aria-label={`ব্যাগে ${totalQty.toLocaleString('bn-BD')}টি ঘড়ি`}
                className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-light-secondary text-light-on-secondary font-label text-label-sm tabular-nums"
              >
                {totalQty.toLocaleString('bn-BD')}
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
