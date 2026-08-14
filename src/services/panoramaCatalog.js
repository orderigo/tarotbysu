/**
 * Panorama catalog + upload service for 360 Tour Mode.
 *
 * Default Pano section: up to 5 curated panoramas from the `default_panoramas`
 * table (public read). Pano Upload Mode: a logged-in user uploads a custom
 * 360 panorama to the Supabase `panoramas` storage bucket with a transaction
 * time and an optional name/description. Both can be loaded into the active
 * 360 Tour Mode viewer via `window.loadLayeredPanorama`.
 */
import { supabase } from '../lib/supabaseClient.js';

const DEFAULT_PANO_LIMIT = 5;
const PANORAMA_BUCKET = 'panoramas';

function requireSupabaseClient() {
  if (!supabase) {
    throw new Error('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
  }
  return supabase;
}

const escapeStoragePath = (value) => String(value || '').replace(/[^\w.-]+/g, '_').slice(0, 80);

/**
 * Normalize a panorama object URL to the canonical public Supabase Storage form.
 *
 * Supabase public object URLs must use `/storage/v1/object/public/<bucket>/...`.
 * A URL stored without the `/public/` segment (e.g. `/storage/v1/object/panoramas/...`)
 * points at the authenticated object endpoint and returns HTTP 400 on an
 * anonymous GET, so the 360 viewer / preview thumbnail cannot load it. This
 * rewrites any panorama URL back to the public endpoint so the browser can load
 * it without an auth token. Non-Supabase URLs (Cloudinary, bundled assets) are
 * returned untouched.
 */
export function normalizePublicPanoramaUrl(url) {
  if (!url || typeof url !== 'string') return url;
  if (!/\/storage\/v1\/object\//i.test(url)) return url;
  const publicSegment = '/storage/v1/object/public/';
  if (url.includes(publicSegment)) return url;
  return url.replace(/\/storage\/v1\/object\//i, publicSegment);
}

/**
 * Load the curated Default Pano catalog (public read, newest first).
 * Returns up to `limit` panoramas (default 5) sorted by sort_order.
 */
export async function loadDefaultPanoramas(limit = DEFAULT_PANO_LIMIT) {
  const client = requireSupabaseClient();
  const { data, error } = await client
    .from('default_panoramas')
    .select('id, name, description, image_url, transaction_time, sort_order')
    .eq('is_active', true)
    .order('sort_order', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) {
    console.warn('Unable to load default_panoramas', error);
    return [];
  }
  return (data || []).map((item) => ({
    id: String(item.id),
    name: item.name || 'Default Panorama',
    description: item.description || '',
    imageUrl: normalizePublicPanoramaUrl(item.image_url),
    transactionTime: item.transaction_time || '',
    sortOrder: item.sort_order ?? 0,
    source: 'default',
  }));
}

/**
 * Upload a custom 360 panorama (Pano Upload Mode) to Supabase Storage.
 * @param {File|Blob} file - Image file to upload.
 * @param {Object} options
 * @param {string} options.userId - Current user ID (required).
 * @param {string} [options.name] - Friendly name.
 * @param {string} [options.description] - Optional description.
 * @param {string} [options.transactionTime] - e.g. "1885", "Rainy season 1900".
 * @returns {Promise<Object>} Result with imageUrl + saved panorama row.
 */
export async function uploadCustomPanorama(file, { userId, name, description, transactionTime } = {}) {
  const client = requireSupabaseClient();
  if (!userId) throw new Error('Please log in before uploading a panorama.');
  if (!file) throw new Error('A panorama image file is required.');

  const ext = (file.name || '').split('.').pop() || 'jpg';
  const path = `${userId}/${Date.now()}-${escapeStoragePath(name || 'pano')}.${ext}`;
  const { error: uploadError } = await client
    .storage
    .from(PANORAMA_BUCKET)
    .upload(path, file, { contentType: file.type || 'image/jpeg', upsert: false });
  if (uploadError) {
    throw new Error(`Panorama upload failed: ${uploadError.message}`);
  }

  const { data: publicUrlData } = client.storage.from(PANORAMA_BUCKET).getPublicUrl(path);
  const imageUrl = normalizePublicPanoramaUrl(publicUrlData?.publicUrl);
  if (!imageUrl) throw new Error('Panorama uploaded but no public URL was returned.');

  const { data: saved, error: saveError } = await client
    .from('user_panoramas')
    .insert({
      user_id: userId,
      name: name || 'Custom Panorama',
      description: description || null,
      image_url: imageUrl,
      transaction_time: transactionTime || null,
    })
    .select('id, name, description, image_url, transaction_time, created_at')
    .single();
  if (saveError) {
    throw new Error(`Panorama metadata save failed: ${saveError.message}`);
  }

  return {
    success: true,
    imageUrl,
    panorama: {
      id: String(saved.id),
      name: saved.name,
      description: saved.description || '',
      imageUrl: normalizePublicPanoramaUrl(saved.image_url),
      transactionTime: saved.transaction_time || '',
      source: 'upload',
    },
  };
}

/**
 * List the current user's uploaded panoramas (Pano Upload Mode history).
 */
export async function loadUserPanoramas(userId) {
  const client = requireSupabaseClient();
  if (!userId) return [];
  const { data, error } = await client
    .from('user_panoramas')
    .select('id, name, description, image_url, transaction_time, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(25);
  if (error) {
    console.warn('Unable to load user_panoramas', error);
    return [];
  }
  return (data || []).map((item) => ({
    id: String(item.id),
    name: item.name || 'Custom Panorama',
    description: item.description || '',
    imageUrl: normalizePublicPanoramaUrl(item.image_url),
    transactionTime: item.transaction_time || '',
    source: 'upload',
  }));
}

export const PANO_DEFAULT_LIMIT = DEFAULT_PANO_LIMIT;

export default {
  loadDefaultPanoramas,
  uploadCustomPanorama,
  loadUserPanoramas,
  normalizePublicPanoramaUrl,
  PANO_DEFAULT_LIMIT,
};
