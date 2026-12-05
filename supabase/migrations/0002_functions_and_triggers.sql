-- 0002_functions_and_triggers.sql
-- Triggers, RPCs, Full-Text + Trigram Search, and Rate Limiting

-- 1. Automatic updated_at timestamp trigger
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_listings_updated_at ON public.listings;
CREATE TRIGGER trg_listings_updated_at
  BEFORE UPDATE ON public.listings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Prevent non-service-role users from mutating privileged profile columns
CREATE OR REPLACE FUNCTION public.guard_profile_privileged_fields()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF current_setting('request.jwt.claim.role', true) = 'authenticated' THEN
    IF NEW.is_admin IS DISTINCT FROM OLD.is_admin
       OR NEW.status IS DISTINCT FROM OLD.status
       OR NEW.suspended_reason IS DISTINCT FROM OLD.suspended_reason
       OR NEW.reverify_required IS DISTINCT FROM OLD.reverify_required THEN
      RAISE EXCEPTION 'Cannot modify privileged profile fields';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_profile_privileged ON public.profiles;
CREATE TRIGGER trg_guard_profile_privileged
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_privileged_fields();

-- 3. Update conversation metadata when a message is inserted
CREATE OR REPLACE FUNCTION public.handle_message_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.conversations
  SET
    last_message_at = NEW.created_at,
    last_message_preview = left(NEW.body, 120),
    buyer_last_read_at = CASE WHEN NEW.sender_id = buyer_id THEN NEW.created_at ELSE buyer_last_read_at END,
    seller_last_read_at = CASE WHEN NEW.sender_id = seller_id THEN NEW.created_at ELSE seller_last_read_at END
  WHERE id = NEW.conversation_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_message_insert ON public.messages;
CREATE TRIGGER trg_message_insert
  AFTER INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.handle_message_insert();

-- 4. Security helper functions for RLS
CREATE OR REPLACE FUNCTION public.is_active_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND status = 'active' AND is_admin = true
  );
$$;

-- 5. Atomic serverless rate-limit check RPC (called by FastAPI service role)
CREATE OR REPLACE FUNCTION public.check_and_increment_rate_limit(
  p_key text,
  p_max_requests integer,
  p_window_seconds integer
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_count integer;
  v_window_start timestamptz;
BEGIN
  INSERT INTO public.rate_limits (key, count, window_start)
  VALUES (p_key, 1, v_now)
  ON CONFLICT (key) DO UPDATE
  SET
    count = CASE
      WHEN rate_limits.window_start + make_interval(secs => p_window_seconds) <= v_now THEN 1
      ELSE rate_limits.count + 1
    END,
    window_start = CASE
      WHEN rate_limits.window_start + make_interval(secs => p_window_seconds) <= v_now THEN v_now
      ELSE rate_limits.window_start
    END
  RETURNING count, window_start INTO v_count, v_window_start;

  RETURN v_count <= p_max_requests;
END;
$$;

-- 6. Marketplace Search & Filter RPC (24/page, FTS + trigram typo fallback)
CREATE OR REPLACE FUNCTION public.search_listings(
  p_query text DEFAULT NULL,
  p_category_slug text DEFAULT NULL,
  p_condition text DEFAULT NULL,
  p_min_price integer DEFAULT NULL,
  p_max_price integer DEFAULT NULL,
  p_sort text DEFAULT 'newest',
  p_page integer DEFAULT 1,
  p_page_size integer DEFAULT 24
)
RETURNS TABLE (
  id uuid,
  seller_id uuid,
  category_id uuid,
  category_name text,
  category_slug text,
  title text,
  description text,
  price_inr integer,
  condition text,
  status text,
  created_at timestamptz,
  updated_at timestamptz,
  seller_name text,
  seller_department text,
  seller_academic_year text,
  seller_avatar_url text,
  cover_storage_path text,
  cover_thumb_path text,
  total_count bigint
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH filtered AS (
    SELECT
      l.id,
      l.seller_id,
      l.category_id,
      c.name AS category_name,
      c.slug AS category_slug,
      l.title,
      l.description,
      l.price_inr,
      l.condition,
      l.status,
      l.created_at,
      l.updated_at,
      p.full_name AS seller_name,
      p.department AS seller_department,
      p.academic_year AS seller_academic_year,
      p.avatar_url AS seller_avatar_url,
      (
        SELECT li.storage_path FROM public.listing_images li
        WHERE li.listing_id = l.id
        ORDER BY li.position ASC LIMIT 1
      ) AS cover_storage_path,
      (
        SELECT coalesce(li.thumb_path, li.storage_path) FROM public.listing_images li
        WHERE li.listing_id = l.id
        ORDER BY li.position ASC LIMIT 1
      ) AS cover_thumb_path,
      CASE
        WHEN coalesce(trim(p_query), '') = '' THEN 0::real
        ELSE ts_rank(l.search_vector, websearch_to_tsquery('english', trim(p_query))) +
             similarity(l.title, trim(p_query))
      END AS relevance
    FROM public.listings l
    JOIN public.categories c ON c.id = l.category_id
    JOIN public.profiles p ON p.id = l.seller_id
    WHERE
      l.status = 'available'
      AND l.moderation_status = 'visible'
      AND l.deleted_at IS NULL
      AND l.expires_at > now()
      AND p.status = 'active'
      AND (p_category_slug IS NULL OR p_category_slug = '' OR c.slug = p_category_slug)
      AND (p_condition IS NULL OR p_condition = '' OR l.condition = p_condition)
      AND (p_min_price IS NULL OR l.price_inr >= p_min_price)
      AND (p_max_price IS NULL OR l.price_inr <= p_max_price)
      AND (
        coalesce(trim(p_query), '') = ''
        OR l.search_vector @@ websearch_to_tsquery('english', trim(p_query))
        OR similarity(l.title, trim(p_query)) > 0.18
        OR l.title ILIKE '%' || trim(p_query) || '%'
      )
  )
  SELECT
    f.id, f.seller_id, f.category_id, f.category_name, f.category_slug,
    f.title, f.description, f.price_inr, f.condition, f.status,
    f.created_at, f.updated_at,
    f.seller_name, f.seller_department, f.seller_academic_year, f.seller_avatar_url,
    f.cover_storage_path, f.cover_thumb_path,
    COUNT(*) OVER() AS total_count
  FROM filtered f
  ORDER BY
    CASE WHEN p_sort = 'price_asc' THEN f.price_inr END ASC,
    CASE WHEN p_sort = 'price_desc' THEN f.price_inr END DESC,
    CASE WHEN p_sort = 'relevance' THEN f.relevance END DESC,
    f.created_at DESC
  LIMIT greatest(1, least(p_page_size, 48))
  OFFSET greatest(0, (greatest(1, p_page) - 1) * greatest(1, least(p_page_size, 48)));
$$;
