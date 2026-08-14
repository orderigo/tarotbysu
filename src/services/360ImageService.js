/**
 * 360 Image Generation Service
 *
 * The browser delegates generation, Cloudinary upload, and Supabase persistence
 * to the `generate-360-image` Supabase Edge Function. That keeps CometAPI and
 * Cloudinary secrets off the client while preserving the existing UI contract.
 */

import { supabase } from '../lib/supabaseClient.js';

function requireSupabaseClient() {
  if (!supabase) {
    throw new Error('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
  }

  return supabase;
}

async function getFunctionErrorMessage(error) {
  if (!error?.context) {
    return error?.message || 'Supabase Edge Function invocation failed';
  }

  try {
    const data = await error.context.json();
    return data?.error || data?.message || error.message || 'Supabase Edge Function invocation failed';
  } catch (_parseError) {
    return error.message || 'Supabase Edge Function invocation failed';
  }
}


function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function poll360WorldUntilComplete(initialWorld, userId, options = {}) {
  let world = initialWorld;
  const startedAt = Date.now();
  const timeoutMs = options.pollTimeoutMs || 1000 * 60 * 12;
  const intervalMs = options.pollIntervalMs || 10000;

  while (world?.pending && Date.now() - startedAt < timeoutMs) {
    await sleep(intervalMs);
    world = await invokeGenerate360Function({
      mode: 'poll_3d_world',
      userId,
      locationId: options.locationId || null,
      imageUrl: options.imageUrl || null,
      predictionId: world.predictionId,
      resultUrl: world.resultUrl,
      outputFormat: options.outputFormat || 'ply'
    });
  }

  if (world?.pending) {
    return {
      ...world,
      success: false,
      error: 'WaveSpeed is still processing this 3D world. Please try again in a few minutes.'
    };
  }

  return world;
}

async function invokeGenerate360Function(payload) {
  const client = requireSupabaseClient();
  const { data: sessionData } = await client.auth.getSession();
  const accessToken = sessionData?.session?.access_token;

  if (!accessToken) {
    throw new Error('Please log in before generating a 360 panorama.');
  }

  const { data, error } = await client.functions.invoke('generate-360-image', {
    body: payload,
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  if (error) {
    throw new Error(await getFunctionErrorMessage(error));
  }

  if (!data?.success) {
    throw new Error(data?.error || '360 image generation failed');
  }

  return data;
}

/**
 * Generate a 360 panoramic image from a location description
 * @param {string} location - Location description (e.g., "1885 မန်းလေးမြို့")
 * @param {string} userId - Current user ID
 * @param {Object} options - Additional options
 * @param {string} options.era - Time period (e.g., "1885")
 * @param {string} options.folder - Cloudinary folder (default: '360-images')
 * @returns {Promise<Object>} Result with image URL and metadata
 */
export async function generate360Image(location, userId, options = {}) {
  const { era = null, folder = '360-images' } = options;

  try {
    console.log(`Requesting Supabase Edge Function 360 generation for: ${location}`);
    const result = await invokeGenerate360Function({
      location,
      userId,
      era,
      folder
    });

    return {
      ...result,
      timestamp: result.timestamp || new Date().toISOString()
    };
  } catch (error) {
    console.error('Error in generate360Image:', error);
    return {
      success: false,
      error: error.message,
      timestamp: new Date().toISOString()
    };
  }
}

/**
 * Get user's saved 360 locations
 * @param {string} userId - User ID
 * @param {Object} options - Query options
 * @returns {Promise<Array>} List of saved locations
 */
export async function getMyLocations(userId, options = {}) {
  const { limit = 50, page = 0 } = options;

  try {
    const client = requireSupabaseClient();
    const from = page * limit;
    const to = (page + 1) * limit - 1;
    const selectLocations = () => client
      .from('user_locations')
      .select('id, user_id, location_name, era, image_url, model_url, type, generated_at, created_at, metadata')
      .eq('user_id', userId);

    let { data, error } = await selectLocations()
      .in('type', ['360_panorama', 'normal_capture', 'reconstruction_capture', 'selfie_travel_photo', 'profile_image'])
      .order('generated_at', { ascending: false })
      .range(from, to);

    if (error) {
      throw error;
    }

    // Older saved rows may have a missing or different `type` value. Fall back
    // to all rows for the current user so Profile never appears empty after a
    // successful generation.
    if (!data?.length) {
      const fallback = await selectLocations()
        .order('generated_at', { ascending: false })
        .range(from, to);

      if (fallback.error) {
        throw fallback.error;
      }

      data = fallback.data;
    }

    return (data || []).filter((location) => location.image_url || location.metadata?.tripo_splat_world?.worldUrl || location.model_url);
  } catch (error) {
    console.error('Error fetching My Locations:', error);
    return [];
  }
}

/**
 * Delete a saved 360 location
 * @param {string} locationId - Location ID to delete
 * @param {string} userId - User ID (for authorization)
 * @returns {Promise<Object>} Deletion result
 */
export async function deleteLocation(locationId, userId) {
  try {
    const client = requireSupabaseClient();
    const { data: location, error: fetchError } = await client
      .from('user_locations')
      .select('id, user_id, location_name, era, image_url, model_url, type, generated_at, created_at, metadata')
      .eq('id', locationId)
      .eq('user_id', userId)
      .single();

    if (fetchError || !location) {
      throw new Error('Location not found or unauthorized');
    }

    const { error: deleteError } = await client
      .from('user_locations')
      .delete()
      .eq('id', locationId)
      .eq('user_id', userId);

    if (deleteError) {
      throw deleteError;
    }

    return { success: true, deleted: location };
  } catch (error) {
    console.error('Error deleting location:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Generate a detailed prompt for historical 360 panoramas
 * @param {string} location - Location name
 * @param {string} year - Year (e.g., "1885")
 * @returns {Promise<string>} Detailed prompt
 */
export async function createHistoricalPrompt(location, year) {
  const myanmarMatch = location.match(/[\u1000-\u109F]+/);
  const myanmarText = myanmarMatch ? myanmarMatch[0] : '';
  const englishText = location.replace(/[\u1000-\u109F]/g, '').trim();

  return `Create a highly detailed, photorealistic 360-degree equirectangular panoramic image of ${englishText || location} in the year ${year}.

Environment Details:
- Time of day: Golden hour (late afternoon) with warm, soft lighting
- Weather: Clear sky with gentle clouds, no rain
- Atmosphere: Peaceful, serene, with a sense of historical authenticity
- Architecture: Traditional ${myanmarText || 'Burmese'} architecture from the ${year} era, including wooden buildings, pagodas, and colonial-era structures if applicable
- People: Locals in traditional clothing from ${year}, going about their daily lives
- Landscape: Lush greenery, dirt roads, traditional markets, and cultural landmarks
- Colors: Warm earth tones, golden sunlight, rich cultural colors

Technical Requirements:
- Seamless 360-degree equirectangular projection (2:1 aspect ratio)
- Ultra-high resolution, photorealistic quality
- No visible seams or distortions
- Include fine details in all directions (front, back, left, right, up, down)
- Cinematic lighting with depth and dimension

Style: Photorealistic, historically accurate, immersive, cinematic
Mood: Nostalgic, authentic, culturally rich`;
}

/**
 * Generate an explorable 360 world scene from a panorama image.
 *
 * By default, a 360 panorama is treated as a full scene shell/photosphere because
 * TripoSplat is optimized for object-centric image-to-3D reconstruction rather
 * than reconstructing an entire room/world from an equirectangular panorama.
 * Pass { reconstructionMode: 'tripo_splat' } to request the experimental
 * object-style Gaussian/PLY reconstruction path.
 * @param {string} imageUrl - Public 360 panorama image URL
 * @param {string} userId - Current user ID
 * @param {Object} options - TripoSplat generation options
 * @returns {Promise<Object>} Result with 3D world URL and metadata
 */
export async function generate360WorldFromImage(imageUrl, userId, options = {}) {
  const reconstructionMode = options.reconstructionMode || 'panorama_scene';

  if (reconstructionMode !== 'tripo_splat') {
    return {
      success: true,
      sceneType: 'panorama_scene',
      worldUrl: imageUrl,
      sourceImageUrl: imageUrl,
      message: 'Loaded the 360 panorama as an immersive world scene. Use TripoSplat only for object-focused reconstruction.'
    };
  }

  try {
    const world = await invokeGenerate360Function({
      mode: 'image_to_3d_world',
      imageUrl,
      userId,
      locationId: options.locationId || null,
      numGaussians: options.numGaussians || 262144,
      numInferenceSteps: options.numInferenceSteps || 20,
      guidanceScale: options.guidanceScale || 3,
      outputFormat: options.outputFormat || 'ply',
      maxWaitMs: options.maxWaitMs || 45000
    });

    return poll360WorldUntilComplete(world, userId, {
      ...options,
      imageUrl
    });
  } catch (error) {
    console.error('Error in generate360WorldFromImage:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Generate 360 image with custom prompt through the Edge Function
 * @param {string} customPrompt - Custom prompt for generation
 * @param {string} userId - User ID
 * @returns {Promise<Object>} Generation result
 */
export async function generate360WithCustomPrompt(customPrompt, userId) {
  try {
    return await invokeGenerate360Function({
      customPrompt,
      userId,
      folder: '360-images'
    });
  } catch (error) {
    console.error('Error in generate360WithCustomPrompt:', error);
    return {
      success: false,
      error: error.message
    };
  }
}

export async function saveCapturedImage(imageData, userId, options = {}) {
  try {
    return await invokeGenerate360Function({
      mode: 'save_capture',
      imageData,
      userId,
      folder: options.folder || 'captures',
      location: options.name || 'Captured Image',
      captureType: options.captureType || 'normal_capture'
    });
  } catch (error) {
    console.error('Error saving captured image:', error);
    return { success: false, error: error.message };
  }
}

export async function generateTravelPhotoFromImages(captureImageData, profileImageUrl, userId, options = {}) {
  try {
    return await invokeGenerate360Function({
      mode: 'travel_photo',
      imageData: captureImageData,
      profileImageUrl,
      userId,
      folder: options.folder || 'travel-photos',
      location: options.name || 'AI Travel Photography'
    });
  } catch (error) {
    console.error('Error generating travel photo:', error);
    return { success: false, error: error.message };
  }
}

export async function generate3DModelFromImage(imageUrl, userId, options = {}) {
  const world = await generate360WorldFromImage(imageUrl, userId, {
    ...options,
    reconstructionMode: 'tripo_splat',
    outputFormat: options.outputFormat || 'ply'
  });
  return world;
}

export default {
  generate360Image,
  getMyLocations,
  deleteLocation,
  createHistoricalPrompt,
  generate360WithCustomPrompt,
  generate360WorldFromImage,
  saveCapturedImage,
  generateTravelPhotoFromImages,
  generate3DModelFromImage
};
