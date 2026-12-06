-- seed.sql
-- Safe to re-run via psql.
-- To designate an admin moderator after their first OTP login:
--   UPDATE public.users SET is_admin = true WHERE email = 'moderator@heritageit.edu.in';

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
