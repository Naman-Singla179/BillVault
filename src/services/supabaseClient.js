import { createClient } from '@supabase/supabase-js';

function readEnv(key) {
  if (typeof globalThis !== 'undefined' && globalThis.process?.env?.[key]) {
    return String(globalThis.process.env[key]).trim();
  }
  if (typeof import.meta !== 'undefined' && import.meta.env?.[key]) {
    return String(import.meta.env[key]).trim();
  }
  return '';
}

const supabaseUrl = readEnv('VITE_SUPABASE_URL');
const supabaseAnonKey = readEnv('VITE_SUPABASE_ANON_KEY');

function createSupabaseClient() {
  if (!supabaseUrl || !supabaseAnonKey) {
    return null;
  }
  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
}

export const supabase = createSupabaseClient();
export const isSupabaseConfigured = Boolean(supabase);

export function getSupabaseClient() {
  if (typeof globalThis !== 'undefined' && globalThis.__BILLVAULT_SUPABASE_CLIENT__) {
    return globalThis.__BILLVAULT_SUPABASE_CLIENT__;
  }
  return supabase;
}
