import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  ImagePlus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { z } from 'zod';
import { useAuth } from '../../app/AuthContext';
import {
  createListing,
  getCategories,
  getListingDetail,
  updateListing,
  uploadListingImage,
} from '../../lib/marketplaceApi';
import { compressListingImage, type ProcessedImage } from '../../lib/imageCompression';
import { CONDITIONS, type ListingCondition } from '../../types/domain';

const DRAFT_KEY = 'unitrade_sell_draft_v2';

const listingSchema = z.object({
  title: z.string().trim().min(5, 'Title must be at least 5 characters').max(80, 'Max 80 characters'),
  category_id: z.string().min(1, 'Choose a category'),
  condition: z.enum(['new', 'like_new', 'good', 'fair']),
  price_inr: z
    .number()
    .int('Price must be a whole number')
    .gt(0, 'Price must be > ₹0')
    .lte(1_000_000, 'Max ₹10,00,000'),
  description: z.string().max(1000, 'Description max 1,000 characters'),
});

interface PhotoSlot {
  id: string;
  previewUrl: string;
  processed?: ProcessedImage;
  existingStoragePath?: string;
  existingThumbPath?: string | null;
}

export function SellPage() {
  const { id: editId } = useParams<{ id?: string }>();
  const isEdit = Boolean(editId);
  const { profile } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: getCategories,
  });

  const { data: existingListing } = useQuery({
    queryKey: ['listing', editId],
    queryFn: () => getListingDetail(editId!),
    enabled: isEdit,
  });

  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [condition, setCondition] = useState<ListingCondition | ''>('');
  const [priceStr, setPriceStr] = useState('');
  const [meetupSpot, setMeetupSpot] = useState('');
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState<PhotoSlot[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [draftSavedMsg, setDraftSavedMsg] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isEdit) return;
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const d = JSON.parse(raw) as {
          title?: string;
          categoryId?: string;
          condition?: ListingCondition | '';
          priceStr?: string;
          meetupSpot?: string;
          description?: string;
        };
        if (d.title) setTitle(d.title);
        if (d.categoryId) setCategoryId(d.categoryId);
        if (d.condition) setCondition(d.condition);
        if (d.priceStr) setPriceStr(d.priceStr);
        if (d.meetupSpot) setMeetupSpot(d.meetupSpot);
        if (d.description) setDescription(d.description);
      }
    } catch {
      // ignore
    }
  }, [isEdit]);

  useEffect(() => {
    if (isEdit && existingListing) {
      if (existingListing.seller_id !== profile?.id) {
        navigate('/browse');
        return;
      }
      setTitle(existingListing.title);
      setCategoryId(existingListing.category_id);
      setCondition(existingListing.condition);
      setPriceStr(String(existingListing.price_inr));
      setMeetupSpot(existingListing.meetup_spot || '');
      setDescription(existingListing.description);
      setPhotos(
        (existingListing.images || []).map((img) => ({
          id: img.id,
          previewUrl: img.url || img.storage_path,
          existingStoragePath: img.storage_path,
          existingThumbPath: img.thumb_path,
        }))
      );
    }
  }, [isEdit, existingListing, profile?.id, navigate]);

  const handleSaveDraft = () => {
    if (isEdit) return;
    localStorage.setItem(
      DRAFT_KEY,
      JSON.stringify({ title, categoryId, condition, priceStr, meetupSpot, description })
    );
    setDraftSavedMsg(true);
    setTimeout(() => setDraftSavedMsg(false), 2500);
  };

  const handleFiles = async (files: File[]) => {
    if (!files.length) return;
    setError(null);
    const remaining = 5 - photos.length;
    if (remaining <= 0) {
      setError('Maximum 5 photos allowed per listing.');
      return;
    }
    const chosen = files.slice(0, remaining);
    try {
      const processedSlots: PhotoSlot[] = [];
      for (const file of chosen) {
        const processed = await compressListingImage(file);
        processedSlots.push({
          id: `new-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          previewUrl: processed.previewUrl,
          processed,
        });
      }
      setPhotos((prev) => [...prev, ...processedSlots]);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    await handleFiles(files);
    e.target.value = '';
  };

  const handleDrop = async (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    const files = Array.from(e.dataTransfer.files || []);
    await handleFiles(files);
  };

  const movePhoto = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= photos.length) return;
    setPhotos((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  };

  const removePhoto = (index: number) => {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (photos.length === 0) {
      setError('Please add at least 1 photo of your item (up to 5).');
      return;
    }

    const parsed = listingSchema.safeParse({
      title,
      category_id: categoryId,
      condition: condition || undefined,
      price_inr: Number(priceStr),
      description,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Check your form inputs.');
      return;
    }

    setSubmitting(true);
    try {
      const batchId = `${Date.now()}`;
      const uploadedImages = await Promise.all(
        photos.map(async (slot, index) => {
          if (slot.processed) {
            return uploadListingImage(profile!.id, batchId, slot.processed, index);
          }
          return {
            storage_path: slot.existingStoragePath!,
            thumb_path: slot.existingThumbPath ?? null,
          };
        })
      );

      let resultId = editId;
      if (isEdit && editId) {
        const updated = await updateListing(editId, {
          ...parsed.data,
          meetup_spot: meetupSpot.trim() || undefined,
          images: uploadedImages,
        });
        resultId = updated.id;
      } else {
        const created = await createListing({
          ...parsed.data,
          meetup_spot: meetupSpot.trim() || undefined,
          images: uploadedImages,
        });
        resultId = created.id;
        localStorage.removeItem(DRAFT_KEY);
      }

      void queryClient.invalidateQueries({ queryKey: ['listings'] });
      void queryClient.invalidateQueries({ queryKey: ['my-listings'] });
      navigate(`/listings/${resultId}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex flex-col gap-5">
      {/* Back to browse */}
      <div>
        <Link
          to="/browse"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-secondary hover:text-navy transition-colors"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to browse</span>
        </Link>
      </div>

      {/* Page Heading */}
      <div>
        <h1 className="text-[28px] sm:text-[32px] font-bold text-navy tracking-tight">
          {isEdit ? 'Edit your listing' : 'List an item'}
        </h1>
        <p className="text-[14px] text-ink-secondary mt-0.5">
          Give your gear a second life with another student.
        </p>
      </div>

      {/* 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Form Card */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-8 rounded-panel bg-surface border border-border-subtle shadow-card p-6 sm:p-7 flex flex-col gap-6"
        >
          {/* Photos Section */}
          <div className="flex flex-col gap-3">
            <h2 className="text-[16px] font-bold text-navy">Photos</h2>

            <label
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDrop}
              className="border-[1.5px] border-dashed border-border-dashed rounded-[14px] bg-sage-tint hover:border-sage-text/60 transition-colors py-10 px-6 flex flex-col items-center justify-center text-center cursor-pointer"
            >
              <div className="w-11 h-11 rounded-[10px] bg-sage text-sage-text flex items-center justify-center mb-3">
                <ImagePlus className="w-5 h-5" aria-hidden="true" />
              </div>
              <span className="text-[14px] font-bold text-navy">Add photos</span>
              <span className="text-[12px] text-ink-secondary mt-1">
                Drag and drop or browse · Up to 5 photos
                {photos.length > 0 ? ` (${photos.length}/5 added)` : ''}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={handleFilesSelected}
                className="sr-only"
              />
            </label>

            {photos.length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
                {photos.map((slot, idx) => (
                  <div
                    key={slot.id}
                    className="relative aspect-square rounded-[10px] bg-surface-muted border border-border-subtle overflow-hidden"
                  >
                    <img
                      src={slot.previewUrl}
                      alt={`Upload ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                    {idx === 0 && (
                      <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-navy text-[10px] font-bold text-accent">
                        COVER
                      </span>
                    )}
                    <div className="absolute inset-x-0 bottom-0 bg-navy/80 flex items-center justify-between px-1 py-0.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => movePhoto(idx, -1)}
                        aria-label="Move photo left"
                        className="p-0.5 text-white disabled:opacity-30"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removePhoto(idx)}
                        aria-label="Remove photo"
                        className="p-0.5 text-accent"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === photos.length - 1}
                        onClick={() => movePhoto(idx, 1)}
                        aria-label="Move photo right"
                        className="p-0.5 text-white disabled:opacity-30"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Item Details Section */}
          <div className="flex flex-col gap-4">
            <h2 className="text-[16px] font-bold text-navy">Item details</h2>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="sell-title" className="text-[12px] font-semibold text-navy">
                Item title
              </label>
              <input
                id="sell-title"
                type="text"
                required
                minLength={5}
                maxLength={80}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Engineering Drawing Kit"
                className="h-11 rounded-control bg-surface border border-border-subtle px-3.5 text-[13px] text-navy placeholder:text-ink-muted focus:border-navy focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="sell-category" className="text-[12px] font-semibold text-navy">
                  Category
                </label>
                <select
                  id="sell-category"
                  required
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className={`h-11 rounded-control bg-surface border border-border-subtle px-3.5 text-[13px] focus:border-navy focus:outline-none ${
                    categoryId ? 'text-navy' : 'text-ink-muted'
                  }`}
                >
                  <option value="" disabled>
                    Choose a category
                  </option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id} className="text-navy">
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="sell-condition" className="text-[12px] font-semibold text-navy">
                  Condition
                </label>
                <select
                  id="sell-condition"
                  required
                  value={condition}
                  onChange={(e) => setCondition(e.target.value as ListingCondition)}
                  className={`h-11 rounded-control bg-surface border border-border-subtle px-3.5 text-[13px] focus:border-navy focus:outline-none ${
                    condition ? 'text-navy' : 'text-ink-muted'
                  }`}
                >
                  <option value="" disabled>
                    Choose a condition
                  </option>
                  {CONDITIONS.map((c) => (
                    <option key={c.value} value={c.value} className="text-navy">
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="sell-desc" className="text-[12px] font-semibold text-navy">
                Description
              </label>
              <textarea
                id="sell-desc"
                rows={3}
                maxLength={1000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what's included and mention any signs of wear."
                className="rounded-control bg-surface border border-border-subtle px-3.5 py-2.5 text-[13px] text-navy placeholder:text-ink-muted focus:border-navy focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="sell-price" className="text-[12px] font-semibold text-navy">
                  Asking price (₹)
                </label>
                <input
                  id="sell-price"
                  type="number"
                  required
                  min={1}
                  max={1000000}
                  step={1}
                  value={priceStr}
                  onChange={(e) => setPriceStr(e.target.value)}
                  placeholder="e.g. 450"
                  className="h-11 rounded-control bg-surface border border-border-subtle px-3.5 text-[13px] text-navy tabular-nums placeholder:text-ink-muted focus:border-navy focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="sell-meetup" className="text-[12px] font-semibold text-navy">
                  Preferred meetup spot
                </label>
                <input
                  id="sell-meetup"
                  type="text"
                  maxLength={80}
                  value={meetupSpot}
                  onChange={(e) => setMeetupSpot(e.target.value)}
                  placeholder="e.g. Central Library"
                  className="h-11 rounded-control bg-surface border border-border-subtle px-3.5 text-[13px] text-navy placeholder:text-ink-muted focus:border-navy focus:outline-none"
                />
              </div>
            </div>

            {error && (
              <p role="alert" className="text-sm text-status-sold-text font-medium">
                {error}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              {draftSavedMsg && (
                <span className="text-xs font-medium text-sage-text mr-auto">
                  Draft saved locally
                </span>
              )}
              {!isEdit && (
                <button
                  type="button"
                  onClick={handleSaveDraft}
                  className="h-10 px-4 rounded-control bg-surface border border-border-subtle text-[13px] font-semibold text-navy hover:bg-surface-soft transition-colors"
                >
                  Save as draft
                </button>
              )}
              <button
                type="submit"
                disabled={submitting}
                className="h-10 inline-flex items-center justify-center gap-2 px-5 rounded-control bg-accent hover:bg-accent-hover text-navy text-[13px] font-semibold transition-colors disabled:opacity-50"
              >
                <span>
                  {submitting
                    ? 'Publishing...'
                    : isEdit
                    ? 'Save changes'
                    : 'Publish listing'}
                </span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </form>

        {/* Right: Dark Navy "How It Works" Card + Safety Strip */}
        <aside className="lg:col-span-4 flex flex-col gap-4">
          <div className="rounded-panel bg-navy text-white p-6 flex flex-col gap-5 shadow-card">
            <div>
              <span className="text-[11px] font-bold tracking-[0.06em] uppercase text-accent">
                How it works
              </span>
              <h2 className="text-[22px] font-bold leading-tight mt-1">
                From listing to handoff
              </h2>
            </div>

            <ol className="flex flex-col gap-4">
              <li className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-[8px] bg-accent text-navy text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                  01
                </span>
                <div>
                  <p className="text-[13px] font-bold text-white">Post your item</p>
                  <p className="text-[12px] text-[#B8BAC8] mt-0.5 leading-relaxed">
                    Add a few clear photos, a fair price, and an honest description.
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-[8px] bg-accent text-navy text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                  02
                </span>
                <div>
                  <p className="text-[13px] font-bold text-white">Reply in Messages</p>
                  <p className="text-[12px] text-[#B8BAC8] mt-0.5 leading-relaxed">
                    Answer questions and agree on a time and place to meet.
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-[8px] bg-accent text-navy text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                  03
                </span>
                <div>
                  <p className="text-[13px] font-bold text-white">Trade on campus</p>
                  <p className="text-[12px] text-[#B8BAC8] mt-0.5 leading-relaxed">
                    Meet in public. The buyer checks the item and pays you in person.
                  </p>
                </div>
              </li>
            </ol>
          </div>

          <div className="rounded-[14px] bg-sage border border-sage-border p-4 flex items-start gap-3">
            <ShieldCheck className="w-4 h-4 text-sage-text shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-[12px] font-medium text-sage-text leading-relaxed">
              UniTrade never processes payments. Settle up at the meetup.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
