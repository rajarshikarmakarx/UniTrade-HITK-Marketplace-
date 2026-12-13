-- 0003_housekeeping_indexes.sql
-- Indexes to keep cron housekeeping purges fast

CREATE INDEX IF NOT EXISTS idx_rate_limits_window_start
  ON public.rate_limits (window_start);

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_expires
  ON public.refresh_tokens (expires_at);
