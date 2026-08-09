/**
 * Supabase Client Setup
 * This file initializes the Supabase client for database operations.
 * Ensure environment variables (SUPABASE_URL, SUPABASE_ANON_KEY) are set in Vercel.
 */

import { createClient } from '@supabase/supabase-js';

// Initialize Supabase client
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Supabase URL and Anon Key must be provided in environment variables.');
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// Example usage:
// const { data, error } = await supabase.from('your_table').select('*');
