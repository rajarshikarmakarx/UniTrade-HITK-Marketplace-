import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Flag,
  Heart,
  Maximize2,
  MessageSquare,
  RotateCcw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { ReportModal } from '../../components/ReportModal';
import {
  deleteListing,
  getListingDetail,
  getOrCreateConversation,
  getSavedListingIds,
  toggleSaveListing,
  updateListingStatus,
} from '../../lib/marketplaceApi';
import {
  conditionLabel,
  conditionToneClass,
  formatInr,
  formatRelativeTime,
  getInitials,
} from '../../lib/format';
import type { ReportTargetType } from '../../types/domain';

export function ListingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { profile } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [photoIdx, setPhotoIdx] = useState(0);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<{
    type: ReportTargetType;
    id: string;
    label: string;
  } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data: listing, isLoading } = useQuery({
    queryKey: ['listing', id],
    queryFn: () => getListingDetail(id!),
    enabled: Boolean(id),
  });

  const { data: savedIds = [] } = useQuery({
    queryKey: ['saved-ids', profile?.id],
    queryFn: () => getSavedListingIds(profile!.id),
    enabled: Boolean(profile?.id),
  });

  const saveMutation = useMutation({
    mutationFn: (isSaved: boolean) => toggleSaveListing(profile!.id, id!, isSaved),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['saved-ids', profile?.id] });
      void queryClient.invalidateQueries({ queryKey: ['saved-listings', profile?.id] });
    },
  });

  const chatMutation = useMutation({
    mutationFn: () => getOrCreateConversation(id!),
    onSuccess: (convo) => {
      void queryClient.invalidateQueries({ queryKey: ['conversations', profile?.id] });
      navigate(`/inbox/${convo.id}`);
    },
    onError: (err) => setActionError((err as Error).message),
  });

  const statusMutation = useMutation({
    mutationFn: (nextStatus: 'available' | 'sold') => updateListingStatus(id!, nextStatus),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['listing', id] });
      void queryClient.invalidateQueries({ queryKey: ['listings'] });
      void queryClient.invalidateQueries({ queryKey: ['my-listings'] });
    },
    onError: (err) => setActionError((err as Error).message),
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteListing(id!),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['listings'] });
      void queryClient.invalidateQueries({ queryKey: ['my-listings'] });
      navigate('/activity');
    },
    onError: (err) => setActionError((err as Error).message),
  });

  if (isLoading) {
    return (
      <div className="max-w-6xl mx-auto px-gutter-lg py-10">
        <div className="h-96 rounded-lg bg-dark-surface-container-low border border-dark-outline-variant animate-pulse" />
      </div>
    );
  }

  if (!listing) {
    return (
      <div className="max-w-6xl mx-auto px-gutter-lg py-16 text-center flex flex-col items-center gap-4">
        <h1 className="font-headline text-2xl font-semibold">Listing not available</h1>
        <p className="text-sm text-dark-on-surface-variant">
          This listing may have been removed or deleted by the seller.
        </p>
        <Link
          to="/"
          className="px-4 py-2 rounded bg-dark-primary-container text-dark-on-primary-container text-sm"
        >
          Back to Marketplace
        </Link>
      </div>
    );
  }

  const isOwner = Boolean(profile && profile.id === listing.seller_id);
  const isSaved = savedIds.includes(listing.id);
  const loginRedirectUrl = `/login?redirect=${encodeURIComponent(`/listings/${listing.id}`)}`;

  const requireLoginOr = (fn: () => void) => {
    if (!profile) {
      navigate(loginRedirectUrl);
      return;
    }
    fn();
  };
  const photos =
    listing.images && listing.images.length > 0
      ? listing.images.map((im) => im.url || im.storage_path)
      : listing.cover_storage_path
      ? [listing.cover_storage_path]
      : [];
  const activePhoto = photos[photoIdx] || null;

  return (
    <div className="max-w-6xl mx-auto px-gutter-md sm:px-gutter-lg py-8 flex flex-col gap-gutter-lg">
      <div className="flex items-center justify-between">
        <Link
          to="/browse"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-dark-on-surface-variant hover:text-dark-on-surface"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to Marketplace</span>
        </Link>
        <span className="font-mono text-xs text-dark-on-surface-variant">
          Posted {formatRelativeTime(listing.created_at)}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
        {/* Left: Image Gallery (up to 6 images with swipe & zoom) */}
        <section className="lg:col-span-7 flex flex-col gap-3">
          <div className="relative aspect-[4/3] w-full rounded-lg bg-dark-surface-container-low border border-dark-outline-variant overflow-hidden flex items-center justify-center">
            {activePhoto ? (
              <img
                src={activePhoto}
                alt={`${listing.title} photo ${photoIdx + 1}`}
                className="w-full h-full object-contain bg-dark-surface-container"
              />
            ) : (
              <span className="font-mono text-sm text-dark-on-surface-variant">
                No photo available
              </span>
            )}

            {photos.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Previous photo"
                  onClick={() => setPhotoIdx((i) => (i - 1 + photos.length) % photos.length)}
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/70 border border-dark-outline-variant text-white flex items-center justify-center hover:border-accent"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  aria-label="Next photo"
                  onClick={() => setPhotoIdx((i) => (i + 1) % photos.length)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/70 border border-dark-outline-variant text-white flex items-center justify-center hover:border-accent"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}

            {activePhoto && (
              <button
                type="button"
                onClick={() => setZoomOpen(true)}
                aria-label="Zoom image"
                className="absolute bottom-3 right-3 px-2.5 py-1.5 rounded bg-black/75 border border-dark-outline-variant text-xs font-mono text-white flex items-center gap-1"
              >
                <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Zoom</span>
              </button>
            )}
          </div>

          {photos.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {photos.map((url, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setPhotoIdx(idx)}
                  aria-label={`View photo ${idx + 1}`}
                  className={`w-20 h-16 shrink-0 rounded overflow-hidden border ${
                    idx === photoIdx ? 'border-accent' : 'border-dark-outline-variant opacity-70'
                  }`}
                >
                  <img src={url} alt="" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Right: Details, Seller Card & Actions */}
        <section className="lg:col-span-5 flex flex-col gap-gutter-lg p-gutter-lg rounded-lg bg-dark-surface-container-low border border-dark-outline-variant">
          <div className="flex items-center justify-between gap-2">
            <Link
              to={`/category/${listing.category_slug}`}
              className="px-2.5 py-1 rounded bg-dark-surface-container-high text-dark-primary font-mono text-xs hover:underline"
            >
              {listing.category_name}
            </Link>
            <span
              className={`px-2.5 py-1 rounded-full font-mono text-xs font-semibold ${
                listing.status === 'available'
                  ? 'bg-success/15 text-success'
                  : 'bg-warning/15 text-warning'
              }`}
            >
              {listing.status === 'available' ? 'AVAILABLE' : 'SOLD'}
            </span>
          </div>

          <div className="flex flex-col gap-2">
            <h1 className="font-headline text-2xl font-semibold text-dark-on-surface">
              {listing.title}
            </h1>
            <div className="flex items-center justify-between">
              <span className="font-headline text-3xl font-bold text-dark-on-surface tabular-nums">
                {formatInr(listing.price_inr)}
              </span>
              <span className={`font-mono text-xs ${conditionToneClass(listing.condition)}`}>
                Condition: {conditionLabel(listing.condition)}
              </span>
            </div>
          </div>

          <p className="text-sm text-dark-on-surface-variant whitespace-pre-wrap leading-relaxed">
            {listing.description || 'No additional description provided.'}
          </p>

          {/* Privacy-Safe Seller Card (AUTH-9 / LST-D3: never display email or phone) */}
          <div className="p-3.5 rounded-md bg-dark-surface-container border border-dark-outline-variant flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-dark-surface-container-high border border-dark-outline-variant flex items-center justify-center font-mono text-xs font-semibold text-dark-primary shrink-0">
                {getInitials(listing.seller_name)}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-dark-on-surface truncate">
                  {listing.seller_name}
                </p>
                <p className="font-mono text-xs text-dark-on-surface-variant truncate">
                  {listing.seller_academic_year} • {listing.seller_department}
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-dark-surface-container-high text-success font-mono text-xs shrink-0">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              VERIFIED
            </span>
          </div>

          {actionError && <p className="text-sm text-dark-error">{actionError}</p>}

          {/* Primary Actions */}
          {isOwner ? (
            <div className="flex flex-col gap-2.5 pt-2 border-t border-dark-outline-variant">
              <div className="grid grid-cols-2 gap-2.5">
                <Link
                  to={`/listings/${listing.id}/edit`}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] rounded bg-dark-surface-container-high border border-dark-outline-variant text-sm font-medium text-dark-on-surface hover:border-accent"
                >
                  <Edit3 className="w-4 h-4" aria-hidden="true" />
                  <span>Edit</span>
                </Link>
                <button
                  type="button"
                  disabled={statusMutation.isPending}
                  onClick={() =>
                    statusMutation.mutate(listing.status === 'available' ? 'sold' : 'available')
                  }
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] rounded bg-dark-primary-container text-dark-on-primary-container text-sm font-medium hover:opacity-90"
                >
                  {listing.status === 'available' ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      <span>Mark as Sold</span>
                    </>
                  ) : (
                    <>
                      <RotateCcw className="w-4 h-4" aria-hidden="true" />
                      <span>Relist</span>
                    </>
                  )}
                </button>
              </div>
              <button
                type="button"
                disabled={deleteMutation.isPending}
                onClick={() => {
                  if (window.confirm('Delete this listing? Existing chats will remain readable.')) {
                    deleteMutation.mutate();
                  }
                }}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] rounded bg-dark-error-container/30 border border-dark-error/40 text-sm font-medium text-dark-error"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                <span>Delete listing</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-3 pt-2 border-t border-dark-outline-variant">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={listing.status === 'sold' || chatMutation.isPending}
                  onClick={() => requireLoginOr(() => chatMutation.mutate())}
                  className="flex-1 inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded bg-dark-primary-container text-dark-on-primary-container text-sm font-medium hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <MessageSquare className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {listing.status === 'sold'
                      ? 'This item has been sold'
                      : !profile
                      ? 'Log in to Buy & Chat Seller'
                      : chatMutation.isPending
                      ? 'Opening chat...'
                      : 'Message Seller'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => requireLoginOr(() => saveMutation.mutate(isSaved))}
                  aria-label={isSaved ? 'Unsave listing' : 'Save listing'}
                  className={`inline-flex items-center justify-center w-11 h-11 rounded border ${
                    isSaved
                      ? 'bg-dark-primary-container/20 border-accent text-dark-primary'
                      : 'bg-dark-surface-container border-dark-outline-variant text-dark-on-surface-variant'
                  }`}
                >
                  <Heart className={`w-5 h-5 ${isSaved ? 'fill-current' : ''}`} />
                </button>
              </div>

              {!profile && listing.status === 'available' && (
                <p className="font-mono text-xs text-dark-on-surface-variant">
                  Verified <span className="text-dark-primary">@heritageit.edu.in</span> login required to message sellers or save items.
                </p>
              )}

              <div className="flex items-center justify-between text-xs text-dark-on-surface-variant pt-1">
                <button
                  type="button"
                  onClick={() =>
                    requireLoginOr(() =>
                      setReportTarget({ type: 'listing', id: listing.id, label: listing.title })
                    )
                  }
                  className="inline-flex items-center gap-1 hover:text-dark-error"
                >
                  <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Report listing</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    requireLoginOr(() =>
                      setReportTarget({
                        type: 'user',
                        id: listing.seller_id,
                        label: listing.seller_name,
                      })
                    )
                  }
                  className="inline-flex items-center gap-1 hover:text-dark-error"
                >
                  <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Report seller</span>
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Image Zoom Lightbox */}
      {zoomOpen && activePhoto && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-4"
          onClick={() => setZoomOpen(false)}
        >
          <button
            type="button"
            aria-label="Close zoom"
            onClick={() => setZoomOpen(false)}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-dark-surface-container-high text-white flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={activePhoto}
            alt={listing.title}
            className="max-w-full max-h-[90vh] object-contain rounded"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {reportTarget && (
        <ReportModal
          open={Boolean(reportTarget)}
          targetType={reportTarget.type}
          targetId={reportTarget.id}
          targetLabel={reportTarget.label}
          onClose={() => setReportTarget(null)}
        />
      )}
    </div>
  );
}
