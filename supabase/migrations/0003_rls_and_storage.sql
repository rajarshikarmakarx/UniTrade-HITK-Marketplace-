-- 0003_rls_and_storage.sql
-- Row Level Security policies, Realtime publication, and Storage buckets

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listing_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;

-- PROFILES (public read of non-sensitive seller info for active profiles; email never stored here)
CREATE POLICY "profiles_select_public_active"
  ON public.profiles FOR SELECT
  TO anon, authenticated
  USING (status = 'active' OR id = auth.uid());

CREATE POLICY "profiles_insert_own"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (id = auth.uid() AND is_admin = false AND status = 'active');

CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (id = auth.uid() AND status = 'active')
  WITH CHECK (id = auth.uid());

-- CATEGORIES (public read so unauthenticated visitors can browse categories)
CREATE POLICY "categories_select_public"
  ON public.categories FOR SELECT
  TO anon, authenticated
  USING (true);

-- LISTINGS (public read for visible listings from active sellers; owners can view their own)
CREATE POLICY "listings_select_visible_or_owner"
  ON public.listings FOR SELECT
  TO anon, authenticated
  USING (
    (auth.uid() IS NOT NULL AND seller_id = auth.uid() AND public.is_active_user())
    OR (
      moderation_status = 'visible'
      AND deleted_at IS NULL
      AND expires_at > now()
      AND EXISTS (
        SELECT 1 FROM public.profiles s
        WHERE s.id = listings.seller_id AND s.status = 'active'
      )
    )
  );

CREATE POLICY "listings_insert_own"
  ON public.listings FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_user() AND seller_id = auth.uid());

CREATE POLICY "listings_update_own"
  ON public.listings FOR UPDATE
  TO authenticated
  USING (public.is_active_user() AND seller_id = auth.uid() AND deleted_at IS NULL)
  WITH CHECK (seller_id = auth.uid());

CREATE POLICY "listings_delete_own"
  ON public.listings FOR DELETE
  TO authenticated
  USING (public.is_active_user() AND seller_id = auth.uid());

-- LISTING IMAGES (public read for visible listings)
CREATE POLICY "listing_images_select_public"
  ON public.listing_images FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.listings l
      WHERE l.id = listing_images.listing_id
        AND (
          (auth.uid() IS NOT NULL AND l.seller_id = auth.uid())
          OR (l.moderation_status = 'visible' AND l.deleted_at IS NULL)
        )
    )
  );

CREATE POLICY "listing_images_manage_own"
  ON public.listing_images FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.listings l
      WHERE l.id = listing_images.listing_id AND l.seller_id = auth.uid()
    )
    AND public.is_active_user()
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.listings l
      WHERE l.id = listing_images.listing_id AND l.seller_id = auth.uid()
    )
    AND public.is_active_user()
  );

-- CONVERSATIONS
CREATE POLICY "conversations_select_participant"
  ON public.conversations FOR SELECT
  TO authenticated
  USING (public.is_active_user() AND (auth.uid() = buyer_id OR auth.uid() = seller_id));

CREATE POLICY "conversations_insert_buyer"
  ON public.conversations FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_active_user()
    AND auth.uid() = buyer_id
    AND buyer_id <> seller_id
    AND EXISTS (
      SELECT 1 FROM public.listings l
      JOIN public.profiles s ON s.id = l.seller_id
      WHERE l.id = listing_id
        AND l.seller_id = seller_id
        AND l.status = 'available'
        AND l.moderation_status = 'visible'
        AND l.deleted_at IS NULL
        AND s.status = 'active'
    )
  );

CREATE POLICY "conversations_update_read_participant"
  ON public.conversations FOR UPDATE
  TO authenticated
  USING (public.is_active_user() AND (auth.uid() = buyer_id OR auth.uid() = seller_id))
  WITH CHECK (auth.uid() = buyer_id OR auth.uid() = seller_id);

-- MESSAGES
CREATE POLICY "messages_select_participant"
  ON public.messages FOR SELECT
  TO authenticated
  USING (
    public.is_active_user()
    AND EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = messages.conversation_id
        AND (c.buyer_id = auth.uid() OR c.seller_id = auth.uid())
    )
  );

CREATE POLICY "messages_insert_participant"
  ON public.messages FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_active_user()
    AND sender_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.conversations c
      JOIN public.profiles bp ON bp.id = c.buyer_id
      JOIN public.profiles sp ON sp.id = c.seller_id
      WHERE c.id = messages.conversation_id
        AND (c.buyer_id = auth.uid() OR c.seller_id = auth.uid())
        AND bp.status = 'active'
        AND sp.status = 'active'
    )
  );

-- SAVED LISTINGS
CREATE POLICY "saved_listings_own"
  ON public.saved_listings FOR ALL
  TO authenticated
  USING (public.is_active_user() AND user_id = auth.uid())
  WITH CHECK (public.is_active_user() AND user_id = auth.uid());

-- REPORTS (insert only for active students; select only via FastAPI service role or admin)
CREATE POLICY "reports_insert_active"
  ON public.reports FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_user() AND reporter_id = auth.uid());

CREATE POLICY "reports_select_admin"
  ON public.reports FOR SELECT
  TO authenticated
  USING (public.is_admin_user());

-- ADMIN AUDIT LOG (immutable, admin/service-role only)
CREATE POLICY "audit_log_select_admin"
  ON public.admin_audit_log FOR SELECT
  TO authenticated
  USING (public.is_admin_user());

-- NOTIFICATIONS
CREATE POLICY "notifications_own"
  ON public.notifications FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "notifications_mark_read_own"
  ON public.notifications FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- REALTIME PUBLICATION
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.conversations;
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;

-- STORAGE BUCKETS
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('listing-images', 'listing-images', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('avatars', 'avatars', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Storage RLS: public read on listing-images; active users read avatars; write only inside {user_id}/...
CREATE POLICY "storage_listing_images_read"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'listing-images' OR (bucket_id = 'avatars' AND public.is_active_user()));

CREATE POLICY "storage_user_folder_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id IN ('listing-images', 'avatars')
    AND public.is_active_user()
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "storage_user_folder_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id IN ('listing-images', 'avatars')
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "storage_user_folder_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id IN ('listing-images', 'avatars')
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
