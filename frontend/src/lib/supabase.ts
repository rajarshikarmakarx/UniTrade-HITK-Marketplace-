import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const explicitDemo = import.meta.env.VITE_DEMO_MODE === 'true';

export const isDemoMode =
  explicitDemo ||
  !supabaseUrl ||
  !supabaseAnonKey ||
  supabaseUrl.includes('your-project.supabase.co');

export const supabase: SupabaseClient | null = !isDemoMode && supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;
