import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    !supabaseUrl.includes('tu-proyecto') &&
    !supabaseAnonKey.includes('tu-supabase')
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    })
  : null;

export function getRequiredSupabase(): SupabaseClient {
  if (!supabase) {
    throw new Error(
      'Supabase no está configurado. Completa VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en el archivo .env.'
    );
  }
  return supabase;
}

export const APP_CONFIG = {
  defaultRestaurantSlug: (import.meta.env.VITE_DEFAULT_RESTAURANT_SLUG as string) || 'aurelia',
  defaultBranchCode: (import.meta.env.VITE_DEFAULT_BRANCH_CODE as string) || 'PRINCIPAL',
  publicAppUrl:
    (import.meta.env.VITE_PUBLIC_APP_URL as string) ||
    (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173'),
};
