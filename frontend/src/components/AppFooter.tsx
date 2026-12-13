import { ArrowUpRight, MapPin } from 'lucide-react';
import { BrandMark } from './BrandMark';

export function AppFooter({ className = '' }: { className?: string }) {
  return (
    <footer className={`bg-navy text-white ${className}`}>
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col md:flex-row items-center justify-between gap-3 text-center md:text-left">
        <BrandMark size={30} variant="dark" />

        <p className="inline-flex items-center gap-1.5 text-[13px] text-[#C8CAD8]">
          <MapPin className="w-3.5 h-3.5 text-accent shrink-0" aria-hidden="true" />
          <span>Made for campus trades. Pay in person, never online.</span>
        </p>

        <p className="text-[13px] text-[#C8CAD8]">
          Designed &amp; Built by{' '}
          <a
            href="https://rajarshikarmakar.pages.dev/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-0.5 font-semibold text-accent hover:underline underline-offset-4"
          >
            <span>Rajarshi Karmakar</span>
            <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          </a>
        </p>
      </div>
    </footer>
  );
}
