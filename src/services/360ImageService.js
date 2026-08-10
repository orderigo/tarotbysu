/**
 * 360 Image Generation Service
 * Handles the complete workflow:
 * 1. Generate detailed prompt using LLM (gemini-3.1-flash-lite-preview)
 * 2. Generate 360 image using Image model (gemini-3.1-flash-lite-image)
 * 3. Upload to Cloudinary
 * 4. Save to Supabase (My Locations)
 * 5. Return the Cloudinary URL
 */

import { generate360Image as generate360ImageFromComet } from '../utils/cometapi.js';
import { uploadBase64Image } from '../utils/cloudinary.js';
import { supabase } from '../lib/supabaseClient.js';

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
    // Step 1: Generate 360 image using CometAPI
    console.log(`Generating 360 image for: ${location}`);
    const { prompt, imageData } = await generate360ImageFromComet(location, era);
    console.log(`Generated prompt: ${prompt.substring(0, 100)}...`);

    // Step 2: Upload to Cloudinary
    console.log('Uploading to Cloudinary...');
    const cloudinaryResult = await uploadBase64Image(imageData, {
      folder,
      public_id: `360-${userId}-${Date.now()}`
    });
    
    const imageUrl = cloudinaryResult.secure_url;
    console.log(`Cloudinary URL: ${imageUrl}`);

    // Step 3: Save to Supabase (My Locations)
    console.log('Saving to Supabase...');
    const { data: savedLocation, error } = await supabase
      .from('user_locations')
      .insert({
        user_id: userId,
        location_name: location,
        era: era,
        image_url: imageUrl,
        cloudinary_public_id: cloudinaryResult.public_id,
        prompt_used: prompt,
        generated_at: new Date().toISOString(),
        type: '360_panorama'
      })
      .select()
      .single();

    if (error) {
      console.error('Error saving to Supabase:', error);
      // Continue even if Supabase save fails
    }

    return {
      success: true,
      imageUrl,
      prompt,
      cloudinaryResult,
      savedLocation,
      timestamp: new Date().toISOString()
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
    const { data, error } = await supabase
      .from('user_locations')
      .select('*')
      .eq('user_id', userId)
      .eq('type', '360_panorama')
      .order('generated_at', { ascending: false })
      .range(page * limit, (page + 1) * limit - 1);

    if (error) {
      throw error;
    }

    return data || [];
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
    // First, get the location to delete from Cloudinary
    const { data: location, error: fetchError } = await supabase
      .from('user_locations')
      .select('*')
      .eq('id', locationId)
      .eq('user_id', userId)
      .single();

    if (fetchError || !location) {
      throw new Error('Location not found or unauthorized');
    }

    // Delete from Cloudinary (optional - uncomment if needed)
    // if (location.cloudinary_public_id) {
    //   await deleteImage(location.cloudinary_public_id);
    // }

    // Delete from Supabase
    const { error: deleteError } = await supabase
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
  // Extract Myanmar text if present
  const myanmarMatch = location.match(/[\u1000-\u109F]+/);
  const myanmarText = myanmarMatch ? myanmarMatch[0] : '';
  const englishText = location.replace(/[\u1000-\u109F]/g, '').trim();

  // Create a highly detailed prompt for historical 360 panorama
  const prompt = `Create a highly detailed, photorealistic 360-degree equirectangular panoramic image of ${englishText || location} in the year ${year}.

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

  return prompt;
}

/**
 * Generate 360 image with custom prompt
 * @param {string} customPrompt - Custom prompt for generation
 * @param {string} userId - User ID
 * @returns {Promise<Object>} Generation result
 */
export async function generate360WithCustomPrompt(customPrompt, userId) {
  try {
    // Use CometAPI directly with custom prompt
    const { generateImage } = await import('../utils/cometapi.js');
    const imageData = await generateImage(customPrompt, {
      generationConfig: {
        aspectRatio: '2:1'
      }
    });

    // Upload to Cloudinary
    const cloudinaryResult = await uploadBase64Image(imageData, {
      folder: '360-images',
      public_id: `360-custom-${userId}-${Date.now()}`
    });

    // Save to Supabase
    const { data: savedLocation } = await supabase
      .from('user_locations')
      .insert({
        user_id: userId,
        location_name: 'Custom Generation',
        image_url: cloudinaryResult.secure_url,
        cloudinary_public_id: cloudinaryResult.public_id,
        prompt_used: customPrompt,
        generated_at: new Date().toISOString(),
        type: '360_panorama'
      })
      .select()
      .single();

    return {
      success: true,
      imageUrl: cloudinaryResult.secure_url,
      prompt: customPrompt,
      savedLocation
    };
  } catch (error) {
    console.error('Error in generate360WithCustomPrompt:', error);
    return {
      success: false,
      error: error.message
    };
  }
}

export default {
  generate360Image,
  getMyLocations,
  deleteLocation,
  createHistoricalPrompt,
  generate360WithCustomPrompt
};
