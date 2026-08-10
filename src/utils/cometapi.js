/**
 * CometAPI Utility
 * Handles both text-to-text (LLM) and text-to-image generation
 * using Gemini models via CometAPI
 */

const API_KEY = import.meta.env.VITE_COMETAPI_KEY;
const BASE_URL = import.meta.env.VITE_COMETAPI_BASE_URL || 'https://api.cometapi.com/v1beta';

// Model configurations
const MODELS = {
  LLM: 'gemini-3.1-flash-lite-preview',
  IMAGE: 'gemini-3.1-flash-lite-image'
};

/**
 * Generate text response using Gemini LLM
 * @param {string} prompt - The text prompt
 * @param {Object} options - Additional options
 * @returns {Promise<string>} Generated text
 */
export async function generateText(prompt, options = {}) {
  const url = `${BASE_URL}/models/${MODELS.LLM}:generateContent`;
  
  const requestBody = {
    contents: [
      {
        parts: [
          {
            text: prompt
          }
        ]
      }
    ],
    ...options
  };

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': API_KEY
      },
      body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`CometAPI LLM Error: ${errorData.error?.message || response.statusText}`);
    }

    const data = await response.json();
    
    if (!data.candidates || data.candidates.length === 0) {
      throw new Error('No text candidates returned');
    }

    return data.candidates[0].content.parts[0].text;
  } catch (error) {
    console.error('Error generating text:', error);
    throw error;
  }
}

/**
 * Generate image from text prompt using Gemini Image model
 * @param {string} prompt - The text prompt for image generation
 * @param {Object} options - Additional options (aspectRatio, etc.)
 * @returns {Promise<string>} Base64 encoded image data
 */
export async function generateImage(prompt, options = {}) {
  const url = `${BASE_URL}/models/${MODELS.IMAGE}:generateContent`;
  
  const requestBody = {
    contents: [
      {
        parts: [
          {
            text: prompt
          }
        ]
      }
    ],
    ...options
  };

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': API_KEY
      },
      body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`CometAPI Image Error: ${errorData.error?.message || response.statusText}`);
    }

    const data = await response.json();
    
    if (!data.candidates || data.candidates.length === 0) {
      throw new Error('No image candidates returned');
    }

    // Return the base64 image data
    return data.candidates[0].content.parts[0].inlineData.data;
  } catch (error) {
    console.error('Error generating image:', error);
    throw error;
  }
}

/**
 * Generate a detailed prompt for 360 panoramic image
 * @param {string} location - Location description (e.g., "1885 မန်းလေးမြို့")
 * @param {string} era - Time period (optional)
 * @returns {Promise<string>} Detailed prompt for 360 image generation
 */
export async function generate360Prompt(location, era = null) {
  const basePrompt = `You are an expert in creating detailed prompts for AI image generation. 
Create a highly detailed, vivid, and immersive prompt for generating a 360-degree panoramic image.

Requirements:
1. The image should be a seamless 360-degree equirectangular panorama
2. Include detailed descriptions of the environment, architecture, people, and atmosphere
3. Specify the time of day, lighting conditions, and weather
4. Mention historical accuracy if applicable
5. Use cinematic and photorealistic style
6. The prompt should be in English for better AI understanding

Location: ${location}
${era ? `Time Period: ${era}` : ''}

Please provide only the prompt text without any additional explanations.`;

  return generateText(basePrompt);
}

/**
 * Generate 360 image from location description
 * @param {string} location - Location description
 * @param {string} era - Time period (optional)
 * @returns {Promise<{prompt: string, imageData: string}>} Generated prompt and image data
 */
export async function generate360Image(location, era = null) {
  // Step 1: Generate detailed prompt
  const prompt = await generate360Prompt(location, era);
  
  // Step 2: Generate image from prompt
  const imageData = await generateImage(prompt, {
    // For 360 images, we want a 2:1 aspect ratio (equirectangular)
    generationConfig: {
      aspectRatio: '2:1'
    }
  });

  return { prompt, imageData };
}

export default {
  generateText,
  generateImage,
  generate360Prompt,
  generate360Image,
  MODELS
};
