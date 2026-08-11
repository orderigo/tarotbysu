import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.48.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

const cometApiKeys = parseSecretList(Deno.env.get('COMETAPI_KEYS') || Deno.env.get('COMETAPI_KEY'));
const cometBaseUrl = Deno.env.get('COMETAPI_BASE_URL') || 'https://api.cometapi.com/v1beta';
const cometTextModel = Deno.env.get('COMETAPI_TEXT_MODEL') || 'gemini-3.1-flash-lite-preview';
const cometImageModel = Deno.env.get('COMETAPI_IMAGE_MODEL') || 'gemini-3.1-flash-lite-image';
const snapgenApiKey = Deno.env.get('SNAPGEN_API_KEY');
const snapgenBaseUrl = Deno.env.get('SNAPGEN_BASE_URL') || 'https://api.snapgen.ai/uapi/v1';
const snapgenImageModel = Deno.env.get('SNAPGEN_IMAGE_MODEL') || 'nano-banana-pro';
const snapgenAspectRatio = Deno.env.get('SNAPGEN_ASPECT_RATIO') || '16:9';
const snapgenStyle = Deno.env.get('SNAPGEN_STYLE') || 'Photorealistic';
const snapgenResolution = Deno.env.get('SNAPGEN_RESOLUTION') || '1K';
const cloudinaryCloudName = Deno.env.get('CLOUDINARY_CLOUD_NAME');
const cloudinaryUploadPreset = Deno.env.get('CLOUDINARY_UPLOAD_PRESET');
const supabaseUrl = Deno.env.get('SUPABASE_URL');
const supabaseServiceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const wavespeedApiKey = Deno.env.get('WAVESPEED_API_KEY');
const tripoSplatEndpoint = Deno.env.get('TRIPOSPLAT_ENDPOINT') || 'https://api.wavespeed.ai/api/v3/tripo3d/triposplat/image-to-3d';

type GenerateRequest = {
  location?: string;
  userId?: string;
  era?: string | null;
  folder?: string;
  customPrompt?: string;
  mode?: 'panorama' | 'image_to_3d_world' | 'poll_3d_world' | 'save_capture' | 'travel_photo';
  imageUrl?: string;
  locationId?: string | null;
  numGaussians?: number;
  numInferenceSteps?: number;
  guidanceScale?: number;
  outputFormat?: 'ply' | 'splat';
  predictionId?: string;
  resultUrl?: string;
  maxWaitMs?: number;
  imageData?: string;
  captureType?: string;
  profileImageUrl?: string;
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

function parseSecretList(value?: string | null) {
  return (value || '')
    .split(/[\n,]+/)
    .map((key) => key.trim())
    .filter(Boolean);
}

function assertEnv(name: string, value?: string | string[]) {
  if (Array.isArray(value) ? value.length === 0 : !value) {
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

function getCometAuthorizationHeader(apiKey: string) {
  return apiKey.startsWith('Bearer ') ? apiKey : `Bearer ${apiKey}`;
}

async function fetchWithCometKeyRotation<T>(operation: string, requestFactory: (apiKey: string) => Promise<T>) {
  assertEnv('COMETAPI_KEYS or COMETAPI_KEY', cometApiKeys);
  const errors: string[] = [];

  for (const [index, apiKey] of cometApiKeys.entries()) {
    try {
      return await requestFactory(apiKey);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      errors.push(`key ${index + 1}: ${message}`);
      console.warn(`CometAPI ${operation} failed with key ${index + 1}; trying next key if available:`, error);
    }
  }

  throw new Error(`CometAPI ${operation} failed for all configured keys: ${errors.join(' | ')}`);
}

function getInlineImageData(data: { candidates?: Array<{ content?: { parts?: Array<{ inlineData?: { data?: string }, inline_data?: { data?: string } }> } }> }) {
  const parts = data?.candidates?.[0]?.content?.parts || [];
  return parts.find((part) => part.inlineData?.data || part.inline_data?.data)?.inlineData?.data
    || parts.find((part) => part.inlineData?.data || part.inline_data?.data)?.inline_data?.data;
}

async function generateText(prompt: string) {
  return fetchWithCometKeyRotation('prompt generation', async (apiKey) => {
    const response = await fetch(`${cometBaseUrl}/models/${cometTextModel}:generateContent`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: getCometAuthorizationHeader(apiKey)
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
  });
}

async function generateCometImage(prompt: string) {
  return fetchWithCometKeyRotation('image generation', async (apiKey) => {
    const response = await fetch(`${cometBaseUrl}/models/${cometImageModel}:generateContent`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: getCometAuthorizationHeader(apiKey)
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
  });
}

async function imageUrlToBase64(imageUrl: string) {
  const response = await fetch(imageUrl);
  if (!response.ok) {
    throw new Error(`Snapgen image download failed (${response.status}): ${await parseResponseError(response)}`);
  }

  const contentType = response.headers.get('content-type') || 'image/jpeg';
  const buffer = await response.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }

  return `data:${contentType};base64,${btoa(binary)}`;
}

async function generateSnapgenImage(prompt: string) {
  assertEnv('SNAPGEN_API_KEY', snapgenApiKey);

  const formData = new FormData();
  formData.append('prompt', prompt);
  formData.append('model', snapgenImageModel);
  formData.append('aspect_ratio', snapgenAspectRatio);
  formData.append('style', snapgenStyle);
  formData.append('resolution', snapgenResolution);

  const response = await fetch(`${snapgenBaseUrl}/generate_image`, {
    method: 'POST',
    headers: {
      'x-api-key': snapgenApiKey!
    },
    body: formData
  });

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(`Snapgen image generation failed (${response.status}): ${data?.error_message || data?.message || response.statusText}`);
  }

  if (data?.status === 3) {
    throw new Error(`Snapgen image generation failed: ${data?.error_message || 'generation failed'}`);
  }

  const imageUrl = data?.generate_result;
  if (!imageUrl || data?.status === 1) {
    throw new Error('Snapgen did not return a completed image URL');
  }

  return imageUrlToBase64(imageUrl);
}

async function generateImage(prompt: string) {
  try {
    return { imageData: await generateCometImage(prompt), provider: 'cometapi' };
  } catch (cometError) {
    if (!snapgenApiKey) {
      throw cometError;
    }

    console.warn('CometAPI image generation failed; falling back to Snapgen nano-banana-pro:', cometError);
    return { imageData: await generateSnapgenImage(prompt), provider: 'snapgen' };
  }
}


async function generateTravelPhoto(captureImageUrl: string, profileImageUrl: string) {
  const prompt = `Using the first image as the travel destination/background reference and the second image as the traveler identity reference, create one photorealistic travel photography image. Keep the person's face and identity from the profile image, blend them naturally into the captured 360 tour scene, realistic lighting, camera perspective, high quality vacation photo. No text, no watermark.`;
  try {
    return { imageData: await generateCometImage(`${prompt}\nDestination image: ${captureImageUrl}\nTraveler profile image: ${profileImageUrl}`), provider: 'cometapi' };
  } catch (cometError) {
    if (!snapgenApiKey) throw cometError;
    console.warn('CometAPI travel photo failed; falling back to Snapgen nano-banana-pro:', cometError);
    return { imageData: await generateSnapgenImage(`${prompt}\nDestination image: ${captureImageUrl}\nTraveler profile image: ${profileImageUrl}`), provider: 'snapgen' };
  }
}

function createLayeredPanoramaRequest(prompt: string) {
  return `Analyze this generated 360 equirectangular panorama prompt and produce layer data for this pipeline:
1. Layer Segmentation: describe SAM / Mask R-CNN compatible object masks as normalized equirectangular coordinates.
2. Background Inpainting: add an inpaintPrompt for every movable foreground or midground layer so hidden background can be regenerated by an image/inpainting worker.
3. Depth Assignment: assign monocular-estimated depth and zIndex values per layer.
4. Multi-Plane Composition: return data usable by Three.js concave layer spheres.

Return strict JSON only, no markdown.
Schema:
{
  "version": "2.0",
  "pipeline": "segmentation-inpaint-depth-multiplane",
  "segmentationModel": "SAM/Mask R-CNN compatible prompt masks",
  "inpaintingModel": "generative inpainting fallback prompt",
  "depthModel": "monocular depth estimation prompt prior",
  "focalHint": "short phrase for the likely main horizon/focal area",
  "horizonBias": number between -0.25 and 0.25,
  "layers": [
    {
      "name":"background sky and distant structures",
      "region":"sky/distant architecture",
      "depth":1,
      "zIndex":0,
      "opacity":1,
      "scale":1,
      "parallax":0,
      "verticalParallax":0,
      "blendMode":"normal",
      "segmentationModel":"SAM-compatible full panorama mask",
      "mask":{"type":"full"},
      "inpaintPrompt":"clean seamless equirectangular background, remove foreground occluders"
    },
    {
      "name":"midground subject layer",
      "region":"main buildings/people/trees",
      "depth":0.55,
      "zIndex":4,
      "opacity":0.22,
      "scale":0.996,
      "parallax":0.006,
      "verticalParallax":0.003,
      "blendMode":"normal",
      "segmentationModel":"SAM or Mask R-CNN object mask",
      "mask":{"type":"rect","x":0.18,"y":0.32,"width":0.64,"height":0.38,"feather":0.05},
      "inpaintPrompt":"reconstruct the panorama scenery hidden behind this midground object with consistent lighting"
    }
  ]
}
Keep 3 to 5 layers. Prefer polygon or ellipse masks for distinct objects and band/rect masks for ground or skyline. Coordinates must be normalized 0..1. Choose subtle parallax values; never exceed 0.02.

Prompt:
${prompt}`;
}

function getFallbackLayeredPanoramaData() {
  return {
    version: '2.0',
    pipeline: 'segmentation-inpaint-depth-multiplane',
    segmentationModel: 'SAM/Mask R-CNN compatible prompt masks',
    inpaintingModel: 'generative inpainting fallback prompt',
    depthModel: 'monocular depth estimation prompt prior',
    focalHint: 'center horizon',
    horizonBias: 0,
    layers: [
      { name: 'background', region: 'distant panorama', depth: 1, zIndex: 0, opacity: 1, scale: 1, parallax: 0, verticalParallax: 0, blendMode: 'normal', mask: { type: 'full' }, inpaintPrompt: 'clean seamless equirectangular background with foreground occluders removed' },
      { name: 'midground', region: 'architecture and people', depth: 0.58, zIndex: 4, opacity: 0.22, scale: 0.996, parallax: 0.006, verticalParallax: 0.003, blendMode: 'normal', mask: { type: 'band', x: 0, y: 0.32, width: 1, height: 0.38, feather: 0.05 }, inpaintPrompt: 'reconstruct scenery hidden behind midground architecture and people' },
      { name: 'foreground', region: 'near ground and objects', depth: 0.3, zIndex: 8, opacity: 0.28, scale: 0.992, parallax: 0.012, verticalParallax: 0.006, blendMode: 'normal', mask: { type: 'band', x: 0, y: 0.58, width: 1, height: 0.3, feather: 0.06 }, inpaintPrompt: 'reconstruct floor, road, or landscape details hidden behind near foreground objects' }
    ]
  };
}

function parseLayeredPanoramaData(text: string) {
  const fallback = getFallbackLayeredPanoramaData();

  try {
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : text);
    return {
      ...fallback,
      ...parsed,
      layers: Array.isArray(parsed.layers) && parsed.layers.length > 0 ? parsed.layers : fallback.layers
    };
  } catch (_error) {
    return fallback;
  }
}

async function generateLayeredPanoramaData(prompt: string) {
  try {
    return parseLayeredPanoramaData(await generateText(createLayeredPanoramaRequest(prompt)));
  } catch (error) {
    console.warn('Layered panorama metadata generation failed; using fallback data:', error);
    return getFallbackLayeredPanoramaData();
  }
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


function clampNumber(value: unknown, min: number, max: number, fallback: number) {
  const numberValue = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numberValue)) return fallback;
  return Math.min(max, Math.max(min, numberValue));
}

type WaveSpeedResult = {
  id?: string;
  requestId?: string;
  prediction_id?: string;
  predictionId?: string;
  urls?: { get?: string };
  data?: WaveSpeedResult;
  result?: WaveSpeedResult;
  status?: string;
  outputs?: unknown[];
  output?: unknown;
  error?: string | { message?: string };
  message?: string;
  model?: string;
};

function getWaveSpeedData(result?: WaveSpeedResult | null): WaveSpeedResult {
  return result?.data || result?.result || result || {};
}

function getPredictionId(result?: WaveSpeedResult | null) {
  const data = getWaveSpeedData(result);
  return data.id || data.requestId || data.prediction_id || data.predictionId
    || result?.id || result?.requestId || result?.prediction_id || result?.predictionId;
}

function getPredictionResultUrl(submitResult: WaveSpeedResult, fallbackPredictionId?: string) {
  const data = getWaveSpeedData(submitResult);
  if (data.urls?.get) return data.urls.get;
  if (submitResult.urls?.get) return submitResult.urls.get;

  const predictionId = getPredictionId(submitResult) || fallbackPredictionId;
  if (!predictionId) {
    console.warn('WaveSpeed TripoSplat submission response did not include a prediction id:', submitResult);
    throw new Error('WaveSpeed did not return a prediction id');
  }

  return `https://api.wavespeed.ai/api/v3/predictions/${predictionId}/result`;
}

function getWaveSpeedMessage(result?: WaveSpeedResult | null) {
  const data = getWaveSpeedData(result);
  const error = data.error || result?.error;
  if (typeof error === 'string') return error;
  return error?.message || data.message || result?.message;
}

function getWaveSpeedStatus(result?: WaveSpeedResult | null) {
  const data = getWaveSpeedData(result);
  return data.status || result?.status;
}

function isWaveSpeedFailureStatus(status?: string) {
  return status === 'failed' || status === 'cancelled' || status === 'canceled';
}

function getWaveSpeedOutputs(result?: WaveSpeedResult | null) {
  const data = getWaveSpeedData(result);
  if (Array.isArray(data.outputs)) return data.outputs;
  if (Array.isArray(result?.outputs)) return result.outputs;
  if (data.output) return Array.isArray(data.output) ? data.output : [data.output];
  if (result?.output) return Array.isArray(result.output) ? result.output : [result.output];
  return [];
}

function parseCompletedTripoSplatWorld(latestResult: WaveSpeedResult | null, submitResult: WaveSpeedResult | null, resultUrl: string) {
  const latestData = getWaveSpeedData(latestResult);
  const outputs = getWaveSpeedOutputs(latestResult);
  const stringOutput = outputs.find((item: unknown) => typeof item === 'string') as string | undefined;
  const objectOutput = outputs.find((item: unknown) => typeof item === 'object' && item !== null && ('url' in item || 'file' in item)) as { url?: string; file?: string } | undefined;
  const worldUrl = stringOutput || objectOutput?.url || objectOutput?.file;

  if (!worldUrl) throw new Error('WaveSpeed completed without a 3D world output URL');

  return {
    predictionId: getPredictionId(latestResult) || getPredictionId(submitResult),
    status: getWaveSpeedStatus(latestResult),
    worldUrl,
    outputs,
    resultUrl,
    model: latestData.model || latestResult?.model || 'tripo3d/triposplat/image-to-3d'
  };
}

async function pollTripoSplatWorld(resultUrl: string, submitResult: WaveSpeedResult | null = null) {
  assertEnv('WAVESPEED_API_KEY', wavespeedApiKey);

  const pollResponse = await fetch(resultUrl, {
    method: 'GET',
    headers: { Authorization: `Bearer ${wavespeedApiKey}` }
  });
  const latestResult = await pollResponse.json().catch(() => null);

  if (!pollResponse.ok) {
    throw new Error(`WaveSpeed TripoSplat polling failed (${pollResponse.status}): ${getWaveSpeedMessage(latestResult) || pollResponse.statusText}`);
  }

  const status = getWaveSpeedStatus(latestResult) || 'processing';
  if (status === 'completed' || status === 'succeeded') {
    return parseCompletedTripoSplatWorld(latestResult, submitResult, resultUrl);
  }

  if (isWaveSpeedFailureStatus(status)) {
    throw new Error(`WaveSpeed TripoSplat generation ${status}: ${getWaveSpeedMessage(latestResult) || 'unknown error'}`);
  }

  return {
    predictionId: getPredictionId(latestResult) || getPredictionId(submitResult),
    status,
    pending: true,
    resultUrl,
    message: 'WaveSpeed is still processing the 3D world. Continue polling for the result.'
  };
}

async function submitTripoSplatWorld(payload: GenerateRequest) {
  assertEnv('WAVESPEED_API_KEY', wavespeedApiKey);

  if (!payload.imageUrl) {
    throw new Error('imageUrl is required for TripoSplat 3D world generation');
  }

  const submitResponse = await fetch(tripoSplatEndpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${wavespeedApiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      image: payload.imageUrl,
      num_gaussians: clampNumber(payload.numGaussians, 32768, 262144, 262144),
      num_inference_steps: clampNumber(payload.numInferenceSteps, 1, 50, 20),
      guidance_scale: clampNumber(payload.guidanceScale, 0, 10, 3),
      output_format: payload.outputFormat || 'ply'
    })
  });

  const submitResult = await submitResponse.json().catch(() => null);
  if (!submitResponse.ok) {
    throw new Error(`WaveSpeed TripoSplat submission failed (${submitResponse.status}): ${getWaveSpeedMessage(submitResult) || submitResponse.statusText}`);
  }

  return {
    submitResult,
    resultUrl: getPredictionResultUrl(submitResult || {})
  };
}

async function generateTripoSplatWorld(payload: GenerateRequest) {
  const { submitResult, resultUrl } = await submitTripoSplatWorld(payload);
  const startedAt = Date.now();
  const maxWaitMs = clampNumber(payload.maxWaitMs, 0, 1000 * 60 * 8, 45000);

  while (Date.now() - startedAt < maxWaitMs) {
    await new Promise((resolve) => setTimeout(resolve, 2500));
    const result = await pollTripoSplatWorld(resultUrl, submitResult);
    if (!('pending' in result)) return result;
  }

  return {
    predictionId: getPredictionId(submitResult),
    status: getWaveSpeedStatus(submitResult) || 'processing',
    pending: true,
    resultUrl,
    message: 'WaveSpeed is still processing the 3D world. Continue polling for the result.'
  };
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

    if (!['image_to_3d_world', 'poll_3d_world', 'save_capture', 'travel_photo'].includes(payload.mode || 'panorama') && !location && !customPrompt) {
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

    if (payload.mode === 'save_capture') {
      if (!payload.imageData) return jsonResponse({ success: false, error: 'imageData is required' }, 400);
      const publicId = `capture-${userId}-${Date.now()}`;
      const cloudinaryResult = await uploadToCloudinary(payload.imageData, folder, publicId);
      const { data: savedLocation, error: saveError } = await supabase
        .from('user_locations')
        .insert({
          user_id: userId,
          location_name: location || 'Captured Image',
          image_url: cloudinaryResult.secure_url,
          cloudinary_public_id: cloudinaryResult.public_id,
          generated_at: new Date().toISOString(),
          type: payload.captureType || 'normal_capture',
          metadata: { generator: 'capture-camera-workflow' }
        })
        .select()
        .single();
      if (saveError) throw new Error(`Supabase save failed: ${saveError.message}`);
      return jsonResponse({ success: true, imageUrl: cloudinaryResult.secure_url, savedLocation, timestamp: new Date().toISOString() });
    }

    if (payload.mode === 'travel_photo') {
      if (!payload.imageData || !payload.profileImageUrl) return jsonResponse({ success: false, error: 'imageData and profileImageUrl are required' }, 400);
      const captureUpload = await uploadToCloudinary(payload.imageData, folder, `travel-source-${userId}-${Date.now()}`);
      const generated = await generateTravelPhoto(captureUpload.secure_url, payload.profileImageUrl);
      const cloudinaryResult = await uploadToCloudinary(generated.imageData, folder, `travel-photo-${userId}-${Date.now()}`);
      const { data: savedLocation, error: saveError } = await supabase
        .from('user_locations')
        .insert({
          user_id: userId,
          location_name: location || 'AI Travel Photography',
          image_url: cloudinaryResult.secure_url,
          cloudinary_public_id: cloudinaryResult.public_id,
          generated_at: new Date().toISOString(),
          type: 'selfie_travel_photo',
          metadata: { generator: 'nano-banana-pro', source_capture_url: captureUpload.secure_url, profile_image_url: payload.profileImageUrl, image_provider: generated.provider }
        })
        .select()
        .single();
      if (saveError) throw new Error(`Supabase save failed: ${saveError.message}`);
      return jsonResponse({ success: true, imageUrl: cloudinaryResult.secure_url, savedLocation, timestamp: new Date().toISOString() });
    }

    if (payload.mode === 'image_to_3d_world' || payload.mode === 'poll_3d_world') {
      const world = payload.mode === 'poll_3d_world'
        ? await pollTripoSplatWorld(payload.resultUrl || getPredictionResultUrl({}, payload.predictionId))
        : await generateTripoSplatWorld(payload);

      if (payload.locationId && !('pending' in world)) {
        const { data: existingLocation, error: fetchLocationError } = await supabase
          .from('user_locations')
          .select('metadata')
          .eq('id', payload.locationId)
          .eq('user_id', userId)
          .maybeSingle();

        if (fetchLocationError) console.warn('Unable to read existing location metadata before TripoSplat update:', fetchLocationError);

        const existingMetadata = typeof existingLocation?.metadata === 'object' && existingLocation.metadata !== null
          ? existingLocation.metadata
          : {};
        const { error: updateError } = await supabase
          .from('user_locations')
          .update({
            metadata: {
              ...existingMetadata,
              tripo_splat_world: {
                ...world,
                source_image_url: payload.imageUrl,
                output_format: payload.outputFormat || 'ply',
                generated_at: new Date().toISOString()
              }
            }
          })
          .eq('id', payload.locationId)
          .eq('user_id', userId);

        if (updateError) console.warn('Unable to attach TripoSplat metadata to saved location:', updateError);
      }

      return jsonResponse({
        success: true,
        ...world,
        sourceImageUrl: payload.imageUrl,
        timestamp: new Date().toISOString()
      });
    }

    const prompt = customPrompt || await generateText(createPromptRequest(location!, payload.era));
    const layeredPanorama = await generateLayeredPanoramaData(prompt);
    const imageGeneration = await generateImage(prompt);
    const imageData = imageGeneration.imageData;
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
          comet_image_model: cometImageModel,
          image_provider: imageGeneration.provider,
          snapgen_image_model: imageGeneration.provider === 'snapgen' ? snapgenImageModel : null,
          layered_panorama: layeredPanorama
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
      layeredPanorama,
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
