import {
  clearStoredTokens,
  getStoredTokens,
  isDemoMode,
  setStoredTokens,
} from './authStorage';
import {
  demoCategories,
  demoComputeAdminStats,
  demoFilterListings,
  demoReportCreate,
  loadDemoState,
  saveDemoState,
} from './demoStore';
import type { ProcessedImage } from './imageCompression';
import type {
  AcademicYear,
  AdminStats,
  AuditLogEntry,
  Category,
  Conversation,
  Listing,
  ListingCondition,
  Message,
  NotificationItem,
  Profile,
  Report,
  ReportReason,
  ReportTargetType,
} from '../types/domain';

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) || '/api';
const DEMO_ALLOWED_DOMAINS = ['heritageit.edu.in'];

let refreshPromise: Promise<string | null> | null = null;

export async function tryRefreshAccessToken(): Promise<string | null> {
  if (isDemoMode) return null;
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const resp = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (!resp.ok) {
        clearStoredTokens();
        return null;
      }
      const data = (await resp.json()) as { access_token: string };
      setStoredTokens(data.access_token);
      return data.access_token;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
  allowRetry = true
): Promise<T> {
  const { accessToken } = getStoredTokens();
  const headers = new Headers(init.headers);
  if (!(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);

  const resp = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
    credentials: 'include',
  });

  if (resp.status === 401 && allowRetry && !path.startsWith('/auth/')) {
    const newToken = await tryRefreshAccessToken();
    if (newToken) {
      return apiFetch<T>(path, init, false);
    }
  }

  const body = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const detail = body?.detail;
    const message =
      typeof detail === 'string'
        ? detail
        : detail?.message || `Request failed (${resp.status})`;
    const err = new Error(message) as Error & { code?: string; reason?: string; status?: number };
    if (typeof detail === 'object' && detail) {
      err.code = detail.code;
      err.reason = detail.reason;
    }
    err.status = resp.status;
    throw err;
  }
  return body as T;
}

// ---- AUTH ----

export async function getAuthConfig(): Promise<{ dev_login_enabled: boolean }> {
  if (isDemoMode) return { dev_login_enabled: true };
  try {
    return await apiFetch<{ dev_login_enabled: boolean }>('/auth/config');
  } catch {
    return { dev_login_enabled: false };
  }
}

export async function devLogin(
  email: string,
  password: string,
  isAdmin = false
): Promise<{ isNewUser: boolean }> {
  const normalized = email.trim().toLowerCase();
  if (isDemoMode) {
    const domain = normalized.split('@')[1]?.toLowerCase() ?? '';
    if (!DEMO_ALLOWED_DOMAINS.includes(domain)) {
      throw new Error(
        `Only verified college emails (${DEMO_ALLOWED_DOMAINS.map((d) => '@' + d).join(', ')}) can register or log in.`
      );
    }
    const state = loadDemoState();
    const isNew = normalized.includes('new');
    const userId = isNew
      ? `demo-user-${Date.now()}`
      : normalized.startsWith('test.buyer')
      ? 'demo-test-buyer'
      : 'demo-student-1';
    state.currentUserId = userId;
    saveDemoState(state);
    return { isNewUser: isNew };
  }

  const res = await apiFetch<{
    access_token: string;
    refresh_token: string;
    is_new_user: boolean;
  }>('/auth/dev-login', {
    method: 'POST',
    body: JSON.stringify({ email: normalized, password, is_admin: isAdmin }),
  });
  setStoredTokens(res.access_token, res.refresh_token);
  return { isNewUser: res.is_new_user };
}

export async function checkEmailAndSendOtp(email: string): Promise<void> {
  const normalized = email.trim().toLowerCase();
  if (isDemoMode) {
    const domain = normalized.split('@')[1]?.toLowerCase() ?? '';
    if (!DEMO_ALLOWED_DOMAINS.includes(domain)) {
      throw new Error(
        `Only verified college emails (${DEMO_ALLOWED_DOMAINS.map((d) => '@' + d).join(', ')}) can register or log in.`
      );
    }
    const state = loadDemoState();
    state.pendingEmail = normalized;
    saveDemoState(state);
    return;
  }

  await apiFetch('/auth/request-otp', {
    method: 'POST',
    body: JSON.stringify({ email: normalized }),
  });
}

export async function verifyEmailOtp(email: string, token: string): Promise<{ isNewUser: boolean }> {
  const normalized = email.trim().toLowerCase();
  if (isDemoMode) {
    if (!/^\d{6}$/.test(token.trim())) {
      throw new Error('Enter a valid 6-digit OTP (hint: use 123456 in Demo Mode).');
    }
    const state = loadDemoState();
    const isNew = normalized.includes('new');
    const userId = isNew ? `demo-user-${Date.now()}` : 'demo-student-1';
    const existing = state.profiles.find((p) => p.id === userId);
    if (existing?.status === 'suspended') {
      throw new Error(`Account suspended: ${existing.suspended_reason || 'Policy violation'}`);
    }
    state.currentUserId = userId;
    saveDemoState(state);
    return { isNewUser: !existing };
  }

  const res = await apiFetch<{
    access_token: string;
    refresh_token: string;
    is_new_user: boolean;
  }>('/auth/verify-otp', {
    method: 'POST',
    body: JSON.stringify({ email: normalized, otp: token.trim() }),
  });
  setStoredTokens(res.access_token, res.refresh_token);
  return { isNewUser: res.is_new_user };
}

export async function signOut(): Promise<void> {
  if (isDemoMode) {
    const state = loadDemoState();
    state.currentUserId = null;
    state.pendingEmail = null;
    saveDemoState(state);
    return;
  }
  await apiFetch('/auth/logout', {
    method: 'POST',
    body: JSON.stringify({}),
  }).catch(() => {});
  clearStoredTokens();
}

// ---- PROFILES ----

export async function getMyProfile(): Promise<{ onboarded: boolean; profile: Profile | null }> {
  if (isDemoMode) {
    const state = loadDemoState();
    if (!state.currentUserId) return { onboarded: false, profile: null };
    const profile = state.profiles.find((p) => p.id === state.currentUserId) ?? null;
    if (profile?.status === 'suspended') {
      const err = new Error(
        `Your account is suspended: ${profile.suspended_reason || 'Policy violation'}`
      ) as Error & { code?: string };
      err.code = 'ACCOUNT_SUSPENDED';
      throw err;
    }
    return { onboarded: Boolean(profile), profile };
  }
  return apiFetch('/profile/me');
}

export async function completeOnboarding(input: {
  full_name: string;
  department: string;
  academic_year: AcademicYear;
  avatar_url?: string | null;
}): Promise<Profile> {
  if (isDemoMode) {
    const state = loadDemoState();
    if (!state.currentUserId) throw new Error('Not signed in');
    const profile: Profile = {
      id: state.currentUserId,
      full_name: input.full_name.trim(),
      department: input.department,
      academic_year: input.academic_year,
      avatar_url: input.avatar_url ?? null,
      expected_graduation_year: new Date().getFullYear() + 2,
      reverify_required: false,
      is_admin: false,
      status: 'active',
      created_at: new Date().toISOString(),
    };
    state.profiles.push(profile);
    saveDemoState(state);
    return profile;
  }
  const res = await apiFetch<{ profile: Profile }>('/profile/onboarding', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.profile;
}

export async function updateMyProfile(input: {
  full_name?: string;
  department?: string;
  academic_year?: AcademicYear;
  avatar_url?: string | null;
}): Promise<Profile> {
  if (isDemoMode) {
    const state = loadDemoState();
    const idx = state.profiles.findIndex((p) => p.id === state.currentUserId);
    if (idx === -1) throw new Error('Profile not found');
    state.profiles[idx] = { ...state.profiles[idx], ...input };
    saveDemoState(state);
    return state.profiles[idx];
  }
  const res = await apiFetch<{ profile: Profile }>('/profile', {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
  return res.profile;
}

export async function reverifyEnrolment(academicYear: AcademicYear): Promise<Profile> {
  if (isDemoMode) {
    const state = loadDemoState();
    const idx = state.profiles.findIndex((p) => p.id === state.currentUserId);
    if (idx === -1) throw new Error('Profile not found');
    state.profiles[idx] = {
      ...state.profiles[idx],
      academic_year: academicYear,
      reverify_required: false,
      expected_graduation_year: new Date().getFullYear() + 1,
    };
    saveDemoState(state);
    return state.profiles[idx];
  }
  const res = await apiFetch<{ profile: Profile }>('/profile/reverify', {
    method: 'POST',
    body: JSON.stringify({ academic_year: academicYear }),
  });
  return res.profile;
}

export async function deleteMyAccount(): Promise<void> {
  if (isDemoMode) {
    const state = loadDemoState();
    const uid = state.currentUserId;
    state.listings = state.listings.map((l) =>
      l.seller_id === uid ? { ...l, deleted_at: new Date().toISOString(), status: 'sold' } : l
    );
    state.profiles = state.profiles.filter((p) => p.id !== uid);
    state.currentUserId = null;
    saveDemoState(state);
    return;
  }
  await apiFetch('/profile', { method: 'DELETE' });
  clearStoredTokens();
}

// ---- CATEGORIES & LISTINGS ----

export async function getCategories(): Promise<Category[]> {
  if (isDemoMode) return demoCategories;
  const res = await apiFetch<{ categories: Category[] }>('/categories');
  return res.categories;
}

export async function searchListings(params: {
  query?: string;
  categorySlug?: string;
  condition?: ListingCondition | '';
  minPrice?: number;
  maxPrice?: number;
  sort?: 'newest' | 'price_asc' | 'price_desc' | 'relevance';
  page?: number;
  pageSize?: number;
}): Promise<{ items: Listing[]; total: number }> {
  if (isDemoMode) {
    return demoFilterListings(loadDemoState(), params);
  }

  const sp = new URLSearchParams();
  if (params.query) sp.set('q', params.query);
  if (params.categorySlug) sp.set('category_slug', params.categorySlug);
  if (params.condition) sp.set('condition', params.condition);
  if (params.minPrice !== undefined) sp.set('min_price', String(params.minPrice));
  if (params.maxPrice !== undefined) sp.set('max_price', String(params.maxPrice));
  if (params.sort) sp.set('sort', params.sort);
  sp.set('page', String(params.page || 1));
  sp.set('page_size', String(params.pageSize || 24));

  return apiFetch<{ items: Listing[]; total: number }>(`/listings?${sp.toString()}`);
}

export async function getListingDetail(id: string): Promise<Listing | null> {
  if (isDemoMode) {
    const state = loadDemoState();
    const item = state.listings.find((l) => l.id === id);
    if (!item || item.deleted_at || item.moderation_status === 'removed') return null;
    return item;
  }

  try {
    const res = await apiFetch<{ listing: Listing }>(`/listings/${id}`);
    return res.listing;
  } catch (err) {
    if ((err as { status?: number }).status === 404) return null;
    throw err;
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image blob'));
    reader.readAsDataURL(blob);
  });
}

export async function uploadListingImage(
  _userId: string,
  _batchId: string,
  processed: ProcessedImage,
  index: number
): Promise<{ storage_path: string; thumb_path: string | null }> {
  if (isDemoMode) {
    const dataUrl = await blobToDataUrl(processed.fullBlob);
    const thumbUrl = await blobToDataUrl(processed.thumbBlob);
    return { storage_path: dataUrl, thumb_path: thumbUrl };
  }

  const form = new FormData();
  form.append('full', processed.fullBlob, `img_${index}.webp`);
  form.append('thumb', processed.thumbBlob, `thumb_${index}.webp`);

  return apiFetch<{ storage_path: string; thumb_path: string | null }>(
    '/uploads/listing-image',
    {
      method: 'POST',
      body: form,
    }
  );
}

export async function createListing(input: {
  category_id: string;
  title: string;
  description: string;
  price_inr: number;
  condition: ListingCondition;
  meetup_spot?: string;
  images: Array<{ storage_path: string; thumb_path?: string | null }>;
}): Promise<Listing> {
  if (isDemoMode) {
    const state = loadDemoState();
    const user = state.profiles.find((p) => p.id === state.currentUserId);
    if (!user) throw new Error('Must be logged in');
    const cat = demoCategories.find((c) => c.id === input.category_id) || demoCategories[0];
    const nowIso = new Date().toISOString();
    const id = `list-${Date.now()}`;
    const newListing: Listing = {
      id,
      seller_id: user.id,
      category_id: cat.id,
      category_name: cat.name,
      category_slug: cat.slug,
      title: input.title.trim(),
      description: input.description.trim(),
      price_inr: input.price_inr,
      condition: input.condition,
      meetup_spot: input.meetup_spot?.trim() || null,
      status: 'available',
      moderation_status: 'visible',
      deleted_at: null,
      expires_at: new Date(Date.now() + 90 * 86400_000).toISOString(),
      created_at: nowIso,
      updated_at: nowIso,
      seller_name: user.full_name,
      seller_department: user.department,
      seller_academic_year: user.academic_year,
      seller_avatar_url: user.avatar_url,
      cover_storage_path: input.images[0]?.storage_path ?? null,
      cover_thumb_path: input.images[0]?.thumb_path ?? input.images[0]?.storage_path ?? null,
      images: input.images.map((im, idx) => ({
        id: `img-${id}-${idx}`,
        listing_id: id,
        storage_path: im.storage_path,
        thumb_path: im.thumb_path ?? null,
        position: idx,
      })),
    };
    state.listings.unshift(newListing);
    saveDemoState(state);
    return newListing;
  }

  const res = await apiFetch<{ listing: Listing }>('/listings', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.listing;
}

export async function updateListing(
  listingId: string,
  input: {
    category_id?: string;
    title?: string;
    description?: string;
    price_inr?: number;
    condition?: ListingCondition;
    meetup_spot?: string;
    images?: Array<{ storage_path: string; thumb_path?: string | null }>;
  }
): Promise<Listing> {
  if (isDemoMode) {
    const state = loadDemoState();
    const idx = state.listings.findIndex((l) => l.id === listingId);
    if (idx === -1) throw new Error('Listing not found');
    const existing = state.listings[idx];
    if (existing.seller_id !== state.currentUserId) throw new Error('Forbidden');
    const cat = input.category_id
      ? demoCategories.find((c) => c.id === input.category_id)
      : undefined;
    state.listings[idx] = {
      ...existing,
      ...input,
      category_name: cat ? cat.name : existing.category_name,
      category_slug: cat ? cat.slug : existing.category_slug,
      cover_storage_path: input.images?.[0]?.storage_path ?? existing.cover_storage_path,
      cover_thumb_path:
        input.images?.[0]?.thumb_path ??
        input.images?.[0]?.storage_path ??
        existing.cover_thumb_path,
      images: input.images
        ? input.images.map((im, i) => ({
            id: `img-${listingId}-${i}`,
            listing_id: listingId,
            storage_path: im.storage_path,
            thumb_path: im.thumb_path ?? null,
            position: i,
          }))
        : existing.images,
      updated_at: new Date().toISOString(),
    };
    saveDemoState(state);
    return state.listings[idx];
  }
  const res = await apiFetch<{ listing: Listing }>(`/listings/${listingId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
  return res.listing;
}

export async function deleteListing(listingId: string): Promise<void> {
  if (isDemoMode) {
    const state = loadDemoState();
    const idx = state.listings.findIndex((l) => l.id === listingId);
    if (idx === -1) throw new Error('Listing not found');
    if (state.listings[idx].seller_id !== state.currentUserId) throw new Error('Forbidden');
    state.listings[idx].deleted_at = new Date().toISOString();
    saveDemoState(state);
    return;
  }
  await apiFetch(`/listings/${listingId}`, { method: 'DELETE' });
}

export async function updateListingStatus(
  listingId: string,
  status: 'available' | 'sold' | 'renew'
): Promise<Listing> {
  if (isDemoMode) {
    const state = loadDemoState();
    const idx = state.listings.findIndex((l) => l.id === listingId);
    if (idx === -1) throw new Error('Listing not found');
    if (state.listings[idx].seller_id !== state.currentUserId) throw new Error('Forbidden');
    state.listings[idx].status = status === 'renew' ? 'available' : status;
    if (status === 'renew') {
      state.listings[idx].expires_at = new Date(Date.now() + 90 * 86400_000).toISOString();
    }
    state.listings[idx].updated_at = new Date().toISOString();
    saveDemoState(state);
    return state.listings[idx];
  }
  const res = await apiFetch<{ listing: Listing }>(`/listings/${listingId}/status`, {
    method: 'POST',
    body: JSON.stringify({ status }),
  });
  return res.listing;
}

// ---- SAVED & MY LISTINGS ----

export async function getSavedListingIds(userId: string): Promise<string[]> {
  if (isDemoMode) {
    const state = loadDemoState();
    return state.saved[userId] || [];
  }
  const items = await getSavedListings(userId);
  return items.map((i) => i.id);
}

export async function toggleSaveListing(userId: string, listingId: string, isSaved: boolean): Promise<void> {
  if (isDemoMode) {
    const state = loadDemoState();
    const current = new Set(state.saved[userId] || []);
    if (isSaved) current.delete(listingId);
    else current.add(listingId);
    state.saved[userId] = Array.from(current);
    saveDemoState(state);
    return;
  }
  await apiFetch(`/saved/${listingId}`, {
    method: isSaved ? 'DELETE' : 'POST',
  });
}

export async function getSavedListings(userId: string): Promise<Listing[]> {
  if (isDemoMode) {
    const state = loadDemoState();
    const ids = new Set(state.saved[userId] || []);
    return state.listings.filter((l) => ids.has(l.id));
  }
  const res = await apiFetch<{ listings: Listing[] }>('/saved');
  return res.listings;
}

export async function getMyListings(userId: string): Promise<Listing[]> {
  if (isDemoMode) {
    const state = loadDemoState();
    return state.listings
      .filter((l) => l.seller_id === userId && !l.deleted_at)
      .map((l) => ({
        ...l,
        conversation_count: state.conversations.filter((c) => c.listing_id === l.id).length,
      }));
  }
  const res = await apiFetch<{ listings: Listing[] }>('/my/listings');
  return res.listings;
}

// ---- CONVERSATIONS & MESSAGING ----

export async function getConversations(userId: string): Promise<Conversation[]> {
  if (isDemoMode) {
    const state = loadDemoState();
    return state.conversations
      .filter((c) => c.buyer_id === userId || c.seller_id === userId)
      .map((c) => {
        const listing = state.listings.find((l) => l.id === c.listing_id);
        const otherId = c.buyer_id === userId ? c.seller_id : c.buyer_id;
        const other = state.profiles.find((p) => p.id === otherId);
        const myLastRead = c.buyer_id === userId ? c.buyer_last_read_at : c.seller_last_read_at;
        const unread = state.messages.filter(
          (m) =>
            m.conversation_id === c.id &&
            m.sender_id !== userId &&
            new Date(m.created_at).getTime() > new Date(myLastRead).getTime()
        ).length;
        return {
          ...c,
          listing: listing
            ? {
                id: listing.id,
                title: listing.title,
                price_inr: listing.price_inr,
                status: listing.status,
                moderation_status: listing.moderation_status || 'visible',
                deleted_at: listing.deleted_at || null,
                cover_url: listing.cover_thumb_path || listing.cover_storage_path || null,
              }
            : undefined,
          other_user: other
            ? {
                id: other.id,
                full_name: other.full_name,
                department: other.department,
                academic_year: other.academic_year,
                avatar_url: other.avatar_url,
                status: other.status,
              }
            : undefined,
          unread_count: unread,
        };
      })
      .sort((a, b) => {
        const ta = new Date(a.last_message_at || a.created_at).getTime();
        const tb = new Date(b.last_message_at || b.created_at).getTime();
        return tb - ta;
      });
  }

  const res = await apiFetch<{ conversations: Conversation[] }>('/conversations');
  return res.conversations;
}

export async function getOrCreateConversation(listingId: string): Promise<Conversation> {
  if (isDemoMode) {
    const state = loadDemoState();
    const uid = state.currentUserId;
    if (!uid) throw new Error('Must be logged in');
    const listing = state.listings.find((l) => l.id === listingId);
    if (!listing || listing.deleted_at) throw new Error('Listing not found');
    if (listing.seller_id === uid) throw new Error('Cannot message your own listing');
    let convo = state.conversations.find(
      (c) => c.listing_id === listingId && c.buyer_id === uid
    );
    if (!convo) {
      if (listing.status === 'sold') throw new Error('This item has been sold');
      const nowIso = new Date().toISOString();
      convo = {
        id: `convo-${Date.now()}`,
        listing_id: listingId,
        buyer_id: uid,
        seller_id: listing.seller_id,
        last_message_at: null,
        last_message_preview: null,
        buyer_last_read_at: nowIso,
        seller_last_read_at: nowIso,
        created_at: nowIso,
      };
      state.conversations.unshift(convo);
      saveDemoState(state);
    }
    return convo;
  }

  const res = await apiFetch<{ conversation: Conversation }>('/conversations', {
    method: 'POST',
    body: JSON.stringify({ listing_id: listingId }),
  });
  return res.conversation;
}

export async function getMessages(
  conversationId: string,
  opts?: { before?: string; limit?: number }
): Promise<{ messages: Message[]; hasMore: boolean }> {
  const limit = opts?.limit ?? 50;
  if (isDemoMode) {
    const state = loadDemoState();
    let list = state.messages
      .filter((m) => m.conversation_id === conversationId)
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
    if (opts?.before) {
      const cutoff = new Date(opts.before).getTime();
      list = list.filter((m) => new Date(m.created_at).getTime() < cutoff);
    }
    const hasMore = list.length > limit;
    const sliced = list.slice(-limit);
    return { messages: sliced, hasMore };
  }

  const sp = new URLSearchParams({ limit: String(limit) });
  if (opts?.before) sp.set('before', opts.before);
  const res = await apiFetch<{ messages: Message[]; has_more: boolean }>(
    `/conversations/${conversationId}/messages?${sp.toString()}`
  );
  return { messages: res.messages, hasMore: res.has_more };
}

export async function sendMessage(conversationId: string, body: string): Promise<Message> {
  if (isDemoMode) {
    const state = loadDemoState();
    const uid = state.currentUserId;
    if (!uid) throw new Error('Must be logged in');
    const convo = state.conversations.find((c) => c.id === conversationId);
    if (!convo) throw new Error('Conversation not found');
    const otherId = convo.buyer_id === uid ? convo.seller_id : convo.buyer_id;
    const other = state.profiles.find((p) => p.id === otherId);
    if (other?.status !== 'active') throw new Error('Messaging is disabled for suspended accounts');

    const nowIso = new Date().toISOString();
    const msg: Message = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      conversation_id: conversationId,
      sender_id: uid,
      body: body.trim(),
      created_at: nowIso,
    };
    state.messages.push(msg);
    convo.last_message_at = nowIso;
    convo.last_message_preview = msg.body.slice(0, 120);
    if (convo.buyer_id === uid) convo.buyer_last_read_at = nowIso;
    else convo.seller_last_read_at = nowIso;
    saveDemoState(state);
    return msg;
  }

  const res = await apiFetch<{ message: Message }>(`/conversations/${conversationId}/messages`, {
    method: 'POST',
    body: JSON.stringify({ body }),
  });
  return res.message;
}

export async function markConversationRead(conversationId: string): Promise<void> {
  if (isDemoMode) {
    const state = loadDemoState();
    const uid = state.currentUserId;
    const convo = state.conversations.find((c) => c.id === conversationId);
    if (convo && uid) {
      const nowIso = new Date().toISOString();
      if (convo.buyer_id === uid) convo.buyer_last_read_at = nowIso;
      else if (convo.seller_id === uid) convo.seller_last_read_at = nowIso;
      saveDemoState(state);
    }
    return;
  }
  await apiFetch(`/conversations/${conversationId}/read`, { method: 'POST' });
}

// ---- REPORTS & NOTIFICATIONS ----

export async function submitReport(input: {
  target_type: ReportTargetType;
  target_id: string;
  reason: ReportReason;
  notes: string;
}): Promise<void> {
  if (isDemoMode) {
    const state = loadDemoState();
    if (!state.currentUserId) throw new Error('Must be logged in');
    demoReportCreate(
      state,
      state.currentUserId,
      input.target_type,
      input.target_id,
      input.reason,
      input.notes
    );
    return;
  }
  await apiFetch('/reports', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function getNotifications(userId: string): Promise<NotificationItem[]> {
  if (isDemoMode) {
    return loadDemoState().notifications.filter((n) => n.user_id === userId);
  }
  const res = await apiFetch<{ notifications: NotificationItem[] }>('/notifications');
  return res.notifications;
}

export async function markNotificationRead(id: string): Promise<void> {
  if (isDemoMode) {
    const state = loadDemoState();
    const n = state.notifications.find((item) => item.id === id);
    if (n) n.read_at = new Date().toISOString();
    saveDemoState(state);
    return;
  }
  await apiFetch(`/notifications/${id}/read`, { method: 'POST' });
}

// ---- ADMIN ----

export async function getAdminStats(): Promise<AdminStats> {
  if (isDemoMode) return demoComputeAdminStats(loadDemoState());
  return apiFetch<AdminStats>('/admin/stats');
}

export async function getAdminListings(q = ''): Promise<Listing[]> {
  if (isDemoMode) {
    const state = loadDemoState();
    return state.listings.filter((l) =>
      !q ? true : l.title.toLowerCase().includes(q.toLowerCase())
    );
  }
  const res = await apiFetch<{ listings: Listing[] }>(
    `/admin/listings?q=${encodeURIComponent(q)}`
  );
  return res.listings;
}

export async function getAdminUsers(q = ''): Promise<Profile[]> {
  if (isDemoMode) {
    const state = loadDemoState();
    return state.profiles.filter((u) =>
      !q ? true : u.full_name.toLowerCase().includes(q.toLowerCase())
    );
  }
  const res = await apiFetch<{ users: Profile[] }>(
    `/admin/users?q=${encodeURIComponent(q)}`
  );
  return res.users;
}

export async function getAdminReports(statusFilter = ''): Promise<Report[]> {
  if (isDemoMode) {
    const state = loadDemoState();
    return state.reports
      .filter((r) => (!statusFilter ? true : r.status === statusFilter))
      .map((r) => {
        const rep = state.profiles.find((p) => p.id === r.reporter_id);
        return {
          ...r,
          reporter: rep
            ? {
                id: rep.id,
                full_name: rep.full_name,
                department: rep.department,
                academic_year: rep.academic_year,
              }
            : undefined,
        };
      });
  }
  const res = await apiFetch<{ reports: Report[] }>(
    `/admin/reports?report_status=${encodeURIComponent(statusFilter)}`
  );
  return res.reports;
}

export async function getAdminAuditLogs(): Promise<AuditLogEntry[]> {
  if (isDemoMode) {
    return loadDemoState().auditLogs;
  }
  const res = await apiFetch<{ logs: AuditLogEntry[] }>('/admin/audit-logs');
  return res.logs;
}

export async function adminRemoveListing(listingId: string, reason: string): Promise<void> {
  if (isDemoMode) {
    const state = loadDemoState();
    const item = state.listings.find((l) => l.id === listingId);
    if (!item) throw new Error('Listing not found');
    item.moderation_status = 'removed';
    item.removed_reason = reason;
    state.notifications.unshift({
      id: `notif-${Date.now()}`,
      user_id: item.seller_id,
      type: 'listing_removed',
      title: 'Listing removed by moderator',
      body: `Your listing "${item.title}" was removed: ${reason}`,
      link: '/activity',
      read_at: null,
      created_at: new Date().toISOString(),
    });
    state.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      admin_id: state.currentUserId || 'admin',
      action: 'REMOVE_LISTING',
      target_type: 'listing',
      target_id: listingId,
      reason,
      metadata: { title: item.title },
      created_at: new Date().toISOString(),
    });
    saveDemoState(state);
    return;
  }
  await apiFetch(`/admin/listings/${listingId}/remove`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export async function adminSuspendUser(userId: string, reason: string): Promise<void> {
  if (isDemoMode) {
    const state = loadDemoState();
    const u = state.profiles.find((p) => p.id === userId);
    if (!u) throw new Error('User not found');
    u.status = 'suspended';
    u.suspended_reason = reason;
    state.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      admin_id: state.currentUserId || 'admin',
      action: 'SUSPEND_USER',
      target_type: 'user',
      target_id: userId,
      reason,
      metadata: {},
      created_at: new Date().toISOString(),
    });
    saveDemoState(state);
    return;
  }
  await apiFetch(`/admin/users/${userId}/suspend`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export async function adminReinstateUser(userId: string, reason: string): Promise<void> {
  if (isDemoMode) {
    const state = loadDemoState();
    const u = state.profiles.find((p) => p.id === userId);
    if (!u) throw new Error('User not found');
    u.status = 'active';
    u.suspended_reason = null;
    state.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      admin_id: state.currentUserId || 'admin',
      action: 'REINSTATE_USER',
      target_type: 'user',
      target_id: userId,
      reason,
      metadata: {},
      created_at: new Date().toISOString(),
    });
    saveDemoState(state);
    return;
  }
  await apiFetch(`/admin/users/${userId}/reinstate`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export async function adminResolveReport(
  reportId: string,
  input: {
    status: 'resolved' | 'dismissed';
    resolution_notes: string;
    action: 'none' | 'remove_listing' | 'suspend_user';
  }
): Promise<void> {
  if (isDemoMode) {
    const state = loadDemoState();
    const rep = state.reports.find((r) => r.id === reportId);
    if (!rep) throw new Error('Report not found');
    if (input.action === 'remove_listing' && rep.target_type === 'listing') {
      await adminRemoveListing(rep.target_id, input.resolution_notes || rep.reason);
    } else if (input.action === 'suspend_user' && rep.target_type === 'user') {
      await adminSuspendUser(rep.target_id, input.resolution_notes || rep.reason);
    }
    const fresh = loadDemoState();
    const targetRep = fresh.reports.find((r) => r.id === reportId)!;
    targetRep.status = input.status;
    targetRep.resolution_notes = input.resolution_notes;
    targetRep.resolved_at = new Date().toISOString();
    fresh.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      admin_id: fresh.currentUserId || 'admin',
      action: `REPORT_${input.status.toUpperCase()}`,
      target_type: 'report',
      target_id: reportId,
      reason: input.resolution_notes || input.status,
      metadata: { linked_action: input.action },
      created_at: new Date().toISOString(),
    });
    saveDemoState(fresh);
    return;
  }
  await apiFetch(`/admin/reports/${reportId}/resolve`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function adminViewReportedConversation(
  reportId: string
): Promise<{ conversation: Conversation; messages: Message[] }> {
  if (isDemoMode) {
    const state = loadDemoState();
    const rep = state.reports.find((r) => r.id === reportId);
    if (!rep || rep.target_type !== 'conversation') {
      throw new Error('Conversation report not found');
    }
    const convo = state.conversations.find((c) => c.id === rep.target_id);
    if (!convo) throw new Error('Conversation not found');
    const msgs = state.messages.filter((m) => m.conversation_id === convo.id);
    state.auditLogs.unshift({
      id: `audit-${Date.now()}`,
      admin_id: state.currentUserId || 'admin',
      action: 'VIEW_REPORTED_CHAT',
      target_type: 'conversation',
      target_id: convo.id,
      reason: `Inspection for report ${reportId}`,
      metadata: { report_id: reportId },
      created_at: new Date().toISOString(),
    });
    saveDemoState(state);
    return { conversation: convo, messages: msgs };
  }
  return apiFetch(`/admin/reports/${reportId}/conversation`);
}

export function createInboxWebSocketUrl(): string | null {
  if (isDemoMode) return null;
  if (API_BASE.startsWith('http://') || API_BASE.startsWith('https://')) {
    const wsBase = API_BASE.replace(/^http/, 'ws').replace(/\/$/, '');
    return `${wsBase}/ws/inbox`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}${API_BASE}/ws/inbox`;
}
