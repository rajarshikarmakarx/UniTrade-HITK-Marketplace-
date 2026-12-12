import { Link } from 'react-router-dom';
import { Heart, MapPin } from 'lucide-react';
import { conditionLabel, formatInr } from '../lib/format';
import type { Listing } from '../types/domain';

interface ListingCardProps {
  listing: Listing;
  isSaved: boolean;
  onToggleSave: (listingId: string, currentlySaved: boolean) => void;
}

export function ListingCard({ listing, isSaved, onToggleSave }: ListingCardProps) {
  const thumb = listing.cover_thumb_path || listing.cover_storage_path;
  const isSold = listing.status === 'sold';
  const spotLabel =
    listing.meetup_spot || listing.seller_department || listing.seller_academic_year;

  return (
    <article className="group h-full flex flex-col rounded-[14px] sm:rounded-card bg-surface border border-border-subtle shadow-card hover:shadow-card-hover transition-all duration-150 overflow-hidden">
      {/* Full-bleed Top Image Container */}
      <div className="relative aspect-[4/3] sm:aspect-[16/10] w-full bg-surface-muted overflow-hidden">
        <Link to={`/listings/${listing.id}`} className="block w-full h-full">
          {thumb ? (
            <img
              src={thumb}
              alt={listing.title}
              loading="lazy"
              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-xs font-semibold text-ink-muted">
              No Photo
            </div>
          )}
        </Link>

        {/* Floating Wishlist Heart (top-right) */}
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            onToggleSave(listing.id, isSaved);
          }}
          aria-label={isSaved ? 'Remove from saved listings' : 'Save listing'}
          className="absolute top-2 right-2 sm:top-2.5 sm:right-2.5 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-surface/95 shadow-sm flex items-center justify-center text-navy transition-transform hover:scale-105"
        >
          <Heart
            className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${
              isSaved ? 'fill-[#E11D48] text-[#E11D48]' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {isSold && (
          <span className="absolute bottom-2 left-2 sm:bottom-2.5 sm:left-2.5 px-2 sm:px-2.5 py-0.5 rounded-full bg-status-sold-bg text-status-sold-text text-[10px] sm:text-[11px] font-bold">
            Sold
          </span>
        )}
      </div>

      {/* Card Body */}
      <Link to={`/listings/${listing.id}`} className="p-2.5 sm:p-4 flex flex-col gap-0.5 sm:gap-1 flex-1">
        <div className="flex items-center justify-between gap-1.5">
          <span className="text-[15px] sm:text-[19px] font-bold text-navy tabular-nums tracking-tight">
            {formatInr(listing.price_inr)}
          </span>
          <span className="px-2 sm:px-2.5 py-0.5 rounded-full bg-sage text-sage-text text-[10px] sm:text-[11px] font-semibold shrink-0">
            {conditionLabel(listing.condition)}
          </span>
        </div>

        <h2 className="text-[13px] sm:text-[14px] font-semibold text-navy line-clamp-1 mt-0.5 sm:mt-1 group-hover:text-sage-text transition-colors">
          {listing.title}
        </h2>

        <p className="inline-flex items-center gap-1 text-[11px] sm:text-[12px] text-ink-secondary truncate mt-auto pt-0.5">
          <MapPin className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
          <span className="truncate">{spotLabel}</span>
        </p>
      </Link>
    </article>
  );
}
