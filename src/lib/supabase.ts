import { createClient } from '@supabase/supabase-js';

import type { Database } from '@/types/database';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** false quando o .env não foi preenchido: o app mostra um aviso em vez de quebrar. */
export const supabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

// Só a anon/publishable key fica no app. Nunca a service_role.
export const supabase = createClient<Database>(
  supabaseUrl ?? 'http://localhost:54321',
  supabaseAnonKey ?? 'missing-anon-key',
  { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } },
);
