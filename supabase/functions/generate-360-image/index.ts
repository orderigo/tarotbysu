import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.48.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

const cometApiKey = Deno.env.get('COMETAPI_KEY');
const cometBaseUrl = Deno.env.get('COMETAPI_BASE_URL') || 'https://api.cometapi.com/v1beta';
const cometTextModel = Deno.env.get('COMETAPI_TEXT_MODEL') || 'gemini-3.1-flash-lite-preview';
const cometImageModel = Deno.env.get('COMETAPI_IMAGE_MODEL') || 'gemini-3.1-flash-lite-image';
const cloudinaryCloudName = Deno.env.get('CLOUDINARY_CLOUD_NAME');
const cloudinaryUploadPreset = Deno.env.get('CLOUDINARY_UPLOAD_PRESET');
const supabaseUrl = Deno.env.get('SUPABASE_URL');
const supabaseServiceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

type GenerateRequest = {
  location?: string;
  userId?: string;
  era?: string | null;
  folder?: string;
  customPrompt?: string;
};

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json'
    }
  });
}

function assertEnv(name: string, value?: string) {
  if (!value) {
    throw new Error(`${name} is not configured for the generate-360-image Edge Function`);
  }
}

async function parseResponseError(response: Response) {
  try {
    const data = await response.json();
    return data?.error?.message || data?.message || response.statusText;
  } catch (_error) {
    return response.statusText;
  }
}

function getCometAuthorizationHeader() {
  assertEnv('COMETAPI_KEY', cometApiKey);
  return cometApiKey!.startsWith('Bearer ') ? cometApiKey! : `Bearer ${cometApiKey}`;
}

function getInlineImageData(data: { candidates?: Array<{ content?: { parts?: Array<{ inlineData?: { data?: string }, inline_data?: { data?: string } }> } }> }) {
  const parts = data?.candidates?.[0]?.content?.parts || [];
  return parts.find((part) => part.inlineData?.data || part.inline_data?.data)?.inlineData?.data
    || parts.find((part) => part.inlineData?.data || part.inline_data?.data)?.inline_data?.data;
}

async function generateText(prompt: string) {
  assertEnv('COMETAPI_KEY', cometApiKey);

  const response = await fetch(`${cometBaseUrl}/models/${cometTextModel}:generateContent`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: getCometAuthorizationHeader()
    },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }]
    })
  });

  if (!response.ok) {
    throw new Error(`CometAPI prompt generation failed (${response.status}): ${await parseResponseError(response)}`);
  }

  const data = await response.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error('CometAPI did not return a prompt candidate');
  }

  return text;
}

async function generateImage(prompt: string) {
  assertEnv('COMETAPI_KEY', cometApiKey);

  const response = await fetch(`${cometBaseUrl}/models/${cometImageModel}:generateContent`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: getCometAuthorizationHeader()
    },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseModalities: ['TEXT', 'IMAGE']
      }
    })
  });

  if (!response.ok) {
    throw new Error(`CometAPI image generation failed (${response.status}): ${await parseResponseError(response)}`);
  }

  const data = await response.json();
  const imageData = getInlineImageData(data);
  if (!imageData) {
    throw new Error('CometAPI did not return image data');
  }

  return imageData;
}

function createPromptRequest(location: string, era?: string | null) {
  return `You are an expert in creating detailed prompts for AI image generation.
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
}

async function uploadToCloudinary(imageData: string, folder: string, publicId: string) {
  assertEnv('CLOUDINARY_CLOUD_NAME', cloudinaryCloudName);
  assertEnv('CLOUDINARY_UPLOAD_PRESET', cloudinaryUploadPreset);

  const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudinaryCloudName}/image/upload`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      file: `data:image/jpeg;base64,${imageData.split(',')[1] || imageData}`,
      upload_preset: cloudinaryUploadPreset,
      folder,
      public_id: publicId,
      resource_type: 'image'
    })
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(`Cloudinary upload failed: ${data?.error?.message || response.statusText}`);
  }

  return data;
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (request.method !== 'POST') {
    return jsonResponse({ success: false, error: 'Method not allowed' }, 405);
  }

  try {
    assertEnv('SUPABASE_URL', supabaseUrl);
    assertEnv('SUPABASE_SERVICE_ROLE_KEY', supabaseServiceRoleKey);

    const payload = await request.json() as GenerateRequest;
    const userId = payload.userId?.trim();
    const location = payload.location?.trim();
    const customPrompt = payload.customPrompt?.trim();
    const folder = payload.folder || '360-images';

    if (!userId) {
      return jsonResponse({ success: false, error: 'userId is required' }, 400);
    }

    if (!location && !customPrompt) {
      return jsonResponse({ success: false, error: 'location or customPrompt is required' }, 400);
    }

    const authHeader = request.headers.get('Authorization');
    if (!authHeader) {
      return jsonResponse({ success: false, error: 'Authorization header is required' }, 401);
    }

    const supabase = createClient(supabaseUrl!, supabaseServiceRoleKey!, {
      auth: { persistSession: false }
    });
    const token = authHeader.replace(/^Bearer\s+/i, '');
    const { data: authData, error: authError } = await supabase.auth.getUser(token);
    if (authError || authData.user?.id !== userId) {
      return jsonResponse({ success: false, error: 'Unauthorized user' }, 401);
    }

    const prompt = customPrompt || await generateText(createPromptRequest(location!, payload.era));
    const imageData = await generateImage(prompt);
    const publicId = `${customPrompt ? '360-custom' : '360'}-${userId}-${Date.now()}`;
    const cloudinaryResult = await uploadToCloudinary(imageData, folder, publicId);

    const { data: savedLocation, error: saveError } = await supabase
      .from('user_locations')
      .insert({
        user_id: userId,
        location_name: location || 'Custom Generation',
        era: payload.era || null,
        image_url: cloudinaryResult.secure_url,
        cloudinary_public_id: cloudinaryResult.public_id,
        prompt_used: prompt,
        generated_at: new Date().toISOString(),
        type: '360_panorama',
        metadata: {
          generator: 'supabase-edge-function',
          comet_text_model: customPrompt ? null : cometTextModel,
          comet_image_model: cometImageModel
        }
      })
      .select()
      .single();

    if (saveError) {
      throw new Error(`Supabase save failed: ${saveError.message}`);
    }

    return jsonResponse({
      success: true,
      imageUrl: cloudinaryResult.secure_url,
      prompt,
      cloudinaryResult,
      savedLocation,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('generate-360-image error:', error);
    return jsonResponse({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown generation error',
      timestamp: new Date().toISOString()
    });
  }
});
