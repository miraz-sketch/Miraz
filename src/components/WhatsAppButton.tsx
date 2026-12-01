import { buildStoreWhatsAppUrl } from '../types/orders';

export function WhatsAppIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M12.031 2C6.508 2 2.016 6.492 2.016 12.015c0 1.766.462 3.49 1.339 5.008L2 22l5.107-1.339a9.975 9.975 0 0 0 4.924 1.298h.004c5.522 0 10.015-4.492 10.015-10.015C22.05 6.422 17.553 2 12.031 2Zm5.839 14.234c-.246.693-1.44 1.326-1.995 1.408-.514.076-1.164.108-1.88-.119-.435-.138-.994-.324-1.713-.634-3.014-1.302-4.982-4.342-5.132-4.542-.15-.2-1.224-1.628-1.224-3.106 0-1.478.774-2.205 1.049-2.505.275-.3.6-.375.8-.375.2 0 .4.002.575.01.184.009.431-.07.674.514.249.6.849 2.078.924 2.228.075.15.125.325.025.525-.1.2-.15.325-.3.5-.15.175-.315.39-.45.524-.15.149-.306.311-.131.611.175.3.778 1.283 1.67 2.078 1.148 1.023 2.115 1.34 2.415 1.49.3.15.475.125.65-.075.175-.2.75-.875.95-1.175.2-.3.4-.25.675-.15.275.1 1.749.825 2.049.975.3.15.5.225.575.35.075.125.075.724-.171 1.417Z" />
    </svg>
  );
}

export function FloatingWhatsAppButton() {
  const href = buildStoreWhatsAppUrl(
    'আসসালামু আলাইকুম, আমি Wristify BD-এর ঘড়ি সম্পর্কে জানতে চাই।'
  );

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="WhatsApp-এ Wristify BD-এর সাথে কথা বলুন"
      className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full bg-[#1B7A43] text-white px-4 py-3 shadow-lg border border-white/15 font-label text-label-md whitespace-nowrap transition-transform duration-state-change ease-out hover:bg-[#156336] hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-accent focus-visible:ring-offset-2"
    >
      <WhatsAppIcon className="w-5 h-5 shrink-0" />
      <span>WhatsApp</span>
    </a>
  );
}
