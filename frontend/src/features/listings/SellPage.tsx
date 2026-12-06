import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, ArrowRight, ImagePlus, Trash2 } from 'lucide-react';
import { z } from 'zod';
import { useAuth } from '../../app/AuthContext';
import {
  createListing,
  getCategories,
  getListingDetail,
  getMyListings,
  updateListing,
  uploadListingImage,
} from '../../lib/marketplaceApi';
import { compressListingImage, type ProcessedImage } from '../../lib/imageCompression';
import { formatInr } from '../../lib/format';
import { CONDITIONS, PROHIBITED_ITEMS, type ListingCondition } from '../../types/domain';

const DRAFT_KEY = 'unitrade_sell_draft_v1';

const listingSchema = z.object({
  title: z.string().trim().min(5, 'Title must be at least 5 characters').max(80, 'Max 80 characters'),
  category_id: z.string().min(1, 'Select a category'),
  condition: z.enum(['new', 'like_new', 'good', 'fair']),
  price_inr: z.number().int('Price must be a whole number').gt(0, 'Price must be > ₹0').lte(1_000_000, 'Max ₹10,00,000'),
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

  const { data: myListings = [] } = useQuery({
    queryKey: ['my-listings', profile?.id],
    queryFn: () => getMyListings(profile!.id),
    enabled: Boolean(profile?.id),
  });

  const { data: existingListing } = useQuery({
    queryKey: ['listing', editId],
    queryFn: () => getListingDetail(editId!),
    enabled: isEdit,
  });

  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [condition, setCondition] = useState<ListingCondition>('like_new');
  const [priceStr, setPriceStr] = useState('');
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState<PhotoSlot[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Restore local draft on /sell (LM-9)
  useEffect(() => {
    if (isEdit) return;
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const d = JSON.parse(raw) as {
          title?: string;
          categoryId?: string;
          condition?: ListingCondition;
          priceStr?: string;
          description?: string;
        };
        if (d.title) setTitle(d.title);
        if (d.categoryId) setCategoryId(d.categoryId);
        if (d.condition) setCondition(d.condition);
        if (d.priceStr) setPriceStr(d.priceStr);
        if (d.description) setDescription(d.description);
      }
    } catch {
      // ignore storage parse error
    }
  }, [isEdit]);

  useEffect(() => {
    if (!categoryId && categories.length > 0) {
      setCategoryId(categories[0].id);
    }
  }, [categories, categoryId]);

  useEffect(() => {
    if (isEdit) return;
    localStorage.setItem(
      DRAFT_KEY,
      JSON.stringify({ title, categoryId, condition, priceStr, description })
    );
  }, [isEdit, title, categoryId, condition, priceStr, description]);

  // Populate edit form
  useEffect(() => {
    if (isEdit && existingListing) {
      if (existingListing.seller_id !== profile?.id) {
        navigate('/');
        return;
      }
      setTitle(existingListing.title);
      setCategoryId(existingListing.category_id);
      setCondition(existingListing.condition);
      setPriceStr(String(existingListing.price_inr));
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

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setError(null);
    const remaining = 6 - photos.length;
    if (remaining <= 0) {
      setError('Maximum 6 photos allowed per listing.');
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
    } finally {
      e.target.value = '';
    }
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
      setError('Please add at least 1 photo of your item (up to 6).');
      return;
    }

    const parsed = listingSchema.safeParse({
      title,
      category_id: categoryId,
      condition,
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
          images: uploadedImages,
        });
        resultId = updated.id;
      } else {
        const created = await createListing({
          ...parsed.data,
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

  const activeMyListings = myListings.filter((l) => l.status === 'available');

  return (
    <div className="max-w-6xl mx-auto px-gutter-md sm:px-gutter-lg py-8 grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
      {/* Left: Listing Form */}
      <section className="lg:col-span-7 p-gutter-lg rounded-lg bg-dark-surface-container-low border border-dark-outline-variant flex flex-col gap-gutter-lg">
        <div className="flex flex-col gap-1">
          <span className="font-mono text-xs text-dark-primary uppercase">
            STUDENT SELLER PORTAL
          </span>
          <h1 className="font-headline text-2xl sm:text-3xl font-semibold text-dark-on-surface">
            {isEdit ? 'Edit listing' : 'List your used stuff'}
          </h1>
          <p className="text-sm text-dark-on-surface-variant">
            Zero commission. Fixed asking price — negotiate directly in private chat.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
          {/* Photos 1-6 */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs text-dark-on-surface-variant uppercase">
                Photos ({photos.length}/6) — First photo is cover
              </span>
              <span className="font-mono text-xs text-dark-on-surface-variant">
                JPEG/PNG/WebP • Max 5 MB
              </span>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {photos.map((slot, idx) => (
                <div
                  key={slot.id}
                  className="relative aspect-square rounded bg-dark-surface-container border border-dark-outline-variant overflow-hidden group"
                >
                  <img
                    src={slot.previewUrl}
                    alt={`Upload ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                  {idx === 0 && (
                    <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-dark-primary-container text-[10px] font-mono text-white">
                      COVER
                    </span>
                  )}
                  <div className="absolute inset-x-0 bottom-0 bg-black/75 flex items-center justify-between px-1 py-0.5">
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
                      className="p-0.5 text-dark-error"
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

              {photos.length < 6 && (
                <label className="aspect-square rounded border border-dashed border-dark-outline-variant hover:border-accent bg-dark-surface-container flex flex-col items-center justify-center gap-1 cursor-pointer text-dark-on-surface-variant hover:text-dark-primary">
                  <ImagePlus className="w-5 h-5" aria-hidden="true" />
                  <span className="font-mono text-[11px]">Add</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={handleFilesSelected}
                    className="sr-only"
                  />
                </label>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="sell-title" className="font-mono text-xs text-dark-on-surface-variant uppercase">
              Item Title (5–80 chars)
            </label>
            <input
              id="sell-title"
              type="text"
              required
              minLength={5}
              maxLength={80}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Omega Mini Drafter + A2 Sheet Tube"
              className="rounded bg-dark-surface-container border border-dark-outline-variant px-3 py-2.5 text-sm text-dark-on-surface focus:border-accent focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="sell-category" className="font-mono text-xs text-dark-on-surface-variant uppercase">
                Category
              </label>
              <select
                id="sell-category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="rounded bg-dark-surface-container border border-dark-outline-variant px-3 py-2.5 text-sm text-dark-on-surface focus:border-accent focus:outline-none"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="sell-condition" className="font-mono text-xs text-dark-on-surface-variant uppercase">
                Condition
              </label>
              <select
                id="sell-condition"
                value={condition}
                onChange={(e) => setCondition(e.target.value as ListingCondition)}
                className="rounded bg-dark-surface-container border border-dark-outline-variant px-3 py-2.5 text-sm text-dark-on-surface focus:border-accent focus:outline-none"
              >
                {CONDITIONS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="sell-price" className="font-mono text-xs text-dark-on-surface-variant uppercase">
              Fixed Asking Price (₹ INR)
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
              placeholder="450"
              className="rounded bg-dark-surface-container border border-dark-outline-variant px-3 py-2.5 text-sm text-dark-on-surface tabular-nums focus:border-accent focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="sell-desc" className="font-mono text-xs text-dark-on-surface-variant uppercase">
              Description (max 1,000 chars)
            </label>
            <textarea
              id="sell-desc"
              rows={4}
              maxLength={1000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Mention brand, size, semester used, or any accessories included..."
              className="rounded bg-dark-surface-container border border-dark-outline-variant px-3 py-2.5 text-sm text-dark-on-surface focus:border-accent focus:outline-none"
            />
          </div>

          {/* Prohibited items policy (REP-5) */}
          <div className="p-3 rounded bg-dark-surface-container border border-dark-outline-variant flex gap-2.5">
            <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-xs text-dark-on-surface-variant">
              <span className="text-dark-on-surface font-medium block mb-1">
                Campus Prohibited Items Policy
              </span>
              Not allowed: {PROHIBITED_ITEMS.join(' • ')}.
            </div>
          </div>

          {error && (
            <p role="alert" className="text-sm text-dark-error">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[44px] py-2.5 rounded bg-dark-primary-container text-dark-on-primary-container text-sm font-medium hover:opacity-90 disabled:opacity-50"
          >
            {submitting
              ? 'Publishing...'
              : isEdit
              ? 'Save Changes'
              : 'Publish Campus Listing'}
          </button>
        </form>
      </section>

      {/* Right: Seller's Active Listings Sidebar */}
      <aside className="lg:col-span-5 flex flex-col gap-gutter-md p-gutter-lg rounded-lg bg-dark-surface-container-low border border-dark-outline-variant">
        <div className="flex items-center justify-between">
          <h2 className="font-title text-lg font-semibold text-dark-on-surface">
            Your active listings
          </h2>
          <span className="font-mono text-xs text-dark-primary">
            {activeMyListings.length} / 30 LIVE
          </span>
        </div>

        {activeMyListings.length === 0 ? (
          <p className="text-sm text-dark-on-surface-variant">
            You have no active listings yet. Publish one to reach verified students.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {activeMyListings.slice(0, 5).map((item) => (
              <div
                key={item.id}
                className="p-3 rounded-md bg-dark-surface-container border border-dark-outline-variant flex flex-col gap-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-dark-primary">
                    {item.category_name.toUpperCase()} • {formatInr(item.price_inr)}
                  </span>
                  <span className="font-mono text-xs text-success">ACTIVE</span>
                </div>
                <Link
                  to={`/listings/${item.id}`}
                  className="text-sm font-semibold text-dark-on-surface hover:text-dark-primary"
                >
                  {item.title}
                </Link>
                <div className="flex items-center justify-between pt-1 border-t border-dark-outline-variant text-xs text-dark-on-surface-variant">
                  <span>{item.conversation_count || 0} chats</span>
                  <Link to={`/listings/${item.id}/edit`} className="text-dark-primary hover:underline">
                    Edit →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </aside>
    </div>
  );
}
