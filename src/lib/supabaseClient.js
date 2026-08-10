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

export const supabase = supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

// Example usage:
// const { data, error } = await supabase.from('your_table').select('*');
