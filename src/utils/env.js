/**
 * Environment Variables Utility
 * Centralized configuration for environment variables used in the app.
 * These are loaded from Vercel environment variables or .env file.
 */

export const env = {
  // Supabase Configuration
  supabase: {
    url: import.meta.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL,
    anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY,
  },
  // App Configuration
  app: {
    name: import.meta.env.VITE_APP_NAME || '8thWall App',
    version: import.meta.env.VITE_APP_VERSION || '1.0.0',
  },
};

// Validate required environment variables
function validateEnv() {
  const required = [
    { name: 'SUPABASE_URL', value: env.supabase.url },
    { name: 'SUPABASE_ANON_KEY', value: env.supabase.anonKey },
  ];

  const missing = required.filter((item) => !item.value);
  if (missing.length > 0) {
    console.warn('Missing environment variables:', missing.map((item) => item.name).join(', '));
  }
}

validateEnv();
