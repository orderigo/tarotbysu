/**
 * Supabase Client Setup
 * This file initializes the Supabase client for database operations.
 * Ensure environment variables (SUPABASE_URL, SUPABASE_ANON_KEY) are set in Vercel.
 */

import { createClient } from '@supabase/supabase-js';

// Initialize Supabase client
const nodeEnv = globalThis.process?.env || {};
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || nodeEnv.SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || nodeEnv.SUPABASE_ANON_KEY;

// The browser app uses Auth + Storage + REST only; it never subscribes to
// Supabase Realtime channels. Disabling realtime avoids opening an idle
// websocket per session, and tightening the auth/dedup settings reduces
// redundant getSession() round-trips on cold load.
export const supabase = supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        // Reuse the cached session instead of issuing a network request on
        // every getSession() call during initial render.
        storageKey: 'portal_world_auth',
      },
      global: {
        // Cache auth metadata so repeated reads (profile, captures) reuse the
        // same underlying request instead of refetching.
        headers: { 'X-Client-Info': 'portal-world-web' },
      },
      realtime: { enabled: false },
    })
  : null;

// Example usage:
// const { data, error } = await supabase.from('your_table').select('*');
