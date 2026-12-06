-- 0001_initial_schema.sql
-- UniTrade Campus Marketplace PostgreSQL Schema (Pure Postgres, no Supabase)

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 1. Users (email is strictly internal/server-side and never exposed in public/seller DTOs)
CREATE TABLE IF NOT EXISTS public.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  full_name text CHECK (full_name IS NULL OR char_length(trim(full_name)) BETWEEN 2 AND 80),
  department text CHECK (department IS NULL OR char_length(trim(department)) BETWEEN 2 AND 80),
  academic_year text CHECK (
    academic_year IS NULL OR academic_year IN ('1st Year', '2nd Year', '3rd Year', '4th Year', '5th Year', 'Postgraduate')
  ),
  avatar_url text,
  expected_graduation_year integer CHECK (expected_graduation_year IS NULL OR expected_graduation_year BETWEEN 2024 AND 2100),
  reverify_required boolean NOT NULL DEFAULT false,
  is_admin boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'deactivated')),
  suspended_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON public.users (email);

-- 2. OTP Codes (10-minute expiry, single use, max 5 verification attempts)
CREATE TABLE IF NOT EXISTS public.otp_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  code_hash text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_otp_codes_email_created ON public.otp_codes (email, created_at DESC);

-- 3. Refresh Tokens (persistent sessions & logout revocation)
CREATE TABLE IF NOT EXISTS public.refresh_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user ON public.refresh_tokens (user_id);

-- 4. Categories (8 seeded campus categories)
CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  slug text NOT NULL UNIQUE,
  sort_order integer NOT NULL DEFAULT 0
);

INSERT INTO public.categories (name, slug, sort_order) VALUES
  ('Hostel Essentials', 'hostel-essentials', 1),
  ('Engineering Drawing Kits', 'engineering-drawing-kits', 2),
  ('Lab Essentials', 'lab-essentials', 3),
  ('Books & Academic Materials', 'books-academic-materials', 4),
  ('Electronics', 'electronics', 5),
  ('Furniture', 'furniture', 6),
  ('Cycles', 'cycles', 7),
  ('Miscellaneous', 'miscellaneous', 8)
ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, sort_order = EXCLUDED.sort_order;

-- 5. Listings
CREATE TABLE IF NOT EXISTS public.listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES public.categories(id),
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 5 AND 80),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 1000),
  price_inr integer NOT NULL CHECK (price_inr > 0 AND price_inr <= 1000000),
  condition text NOT NULL CHECK (condition IN ('new', 'like_new', 'good', 'fair')),
  status text NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'sold')),
  moderation_status text NOT NULL DEFAULT 'visible' CHECK (moderation_status IN ('visible', 'removed')),
  removed_reason text,
  deleted_at timestamptz,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '90 days'),
  search_vector tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(description, '')), 'B')
  ) STORED,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_listings_status_created
  ON public.listings (status, created_at DESC)
  WHERE moderation_status = 'visible' AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_listings_cat_status_price
  ON public.listings (category_id, status, price_inr)
  WHERE moderation_status = 'visible' AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_listings_seller
  ON public.listings (seller_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_listings_search_vector
  ON public.listings USING GIN (search_vector);

CREATE INDEX IF NOT EXISTS idx_listings_title_trgm
  ON public.listings USING GIN (title gin_trgm_ops);

-- 6. Listing Images (1 to 6 photos per listing)
CREATE TABLE IF NOT EXISTS public.listing_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  storage_path text NOT NULL,
  thumb_path text,
  position integer NOT NULL CHECK (position BETWEEN 0 AND 5),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (listing_id, position)
);

CREATE INDEX IF NOT EXISTS idx_listing_images_listing
  ON public.listing_images (listing_id, position ASC);

-- 7. Conversations (one per buyer per listing)
CREATE TABLE IF NOT EXISTS public.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  buyer_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  seller_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  last_message_at timestamptz,
  last_message_preview text,
  buyer_last_read_at timestamptz NOT NULL DEFAULT now(),
  seller_last_read_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (listing_id, buyer_id),
  CHECK (buyer_id <> seller_id)
);

CREATE INDEX IF NOT EXISTS idx_conversations_buyer
  ON public.conversations (buyer_id, last_message_at DESC NULLS LAST);

CREATE INDEX IF NOT EXISTS idx_conversations_seller
  ON public.conversations (seller_id, last_message_at DESC NULLS LAST);

-- 8. Messages
CREATE TABLE IF NOT EXISTS public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(trim(body)) BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_messages_conversation_created
  ON public.messages (conversation_id, created_at DESC);

-- 9. Saved Listings
CREATE TABLE IF NOT EXISTS public.saved_listings (
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, listing_id)
);

-- 10. Reports
CREATE TABLE IF NOT EXISTS public.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  target_type text NOT NULL CHECK (target_type IN ('listing', 'user', 'conversation')),
  target_id uuid NOT NULL,
  reason text NOT NULL CHECK (
    reason IN ('Spam', 'Prohibited item', 'Misleading or fake', 'Harassment', 'Scam attempt', 'Inappropriate content', 'Other')
  ),
  notes text DEFAULT '' CHECK (char_length(coalesce(notes, '')) <= 500),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
  resolved_by uuid REFERENCES public.users(id),
  resolution_notes text CHECK (char_length(coalesce(resolution_notes, '')) <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_reports_unique_open
  ON public.reports (reporter_id, target_type, target_id)
  WHERE status = 'open';

CREATE INDEX IF NOT EXISTS idx_reports_status_created
  ON public.reports (status, created_at DESC);

-- 11. Immutable Admin Audit Log
CREATE TABLE IF NOT EXISTS public.admin_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid NOT NULL REFERENCES public.users(id),
  action text NOT NULL,
  target_type text NOT NULL,
  target_id uuid NOT NULL,
  reason text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_log_created
  ON public.admin_audit_log (created_at DESC);

-- 12. In-App Notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  type text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  link text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_created
  ON public.notifications (user_id, created_at DESC);

-- 13. Rate Limits Table
CREATE TABLE IF NOT EXISTS public.rate_limits (
  key text PRIMARY KEY,
  count integer NOT NULL DEFAULT 1,
  window_start timestamptz NOT NULL DEFAULT now()
);
