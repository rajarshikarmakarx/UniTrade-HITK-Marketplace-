-- seed.sql
-- Reference seed script (safe to re-run).
-- Note: Student profiles correspond to auth.users IDs created via Supabase Auth.
-- To designate an initial campus moderator/admin after their first OTP login:
--   UPDATE public.profiles SET is_admin = true WHERE id = '<ADMIN_AUTH_USER_UUID>';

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
