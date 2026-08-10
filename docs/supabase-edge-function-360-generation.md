# Supabase Edge Function: 360 Image Generation

The browser now calls the `generate-360-image` Supabase Edge Function instead of calling CometAPI and Cloudinary directly. This keeps provider secrets server-side and lets the function generate the prompt, create the 2:1 panorama, upload it to Cloudinary, and save the `user_locations` row in one authenticated workflow.

## Function location

```text
supabase/functions/generate-360-image/index.ts
```

## Required Supabase secrets

Set these secrets in your Supabase project before deploying the function:

```bash
supabase secrets set \
  COMETAPI_KEY=your-cometapi-key \
  COMETAPI_BASE_URL=https://api.cometapi.com/v1beta \
  COMETAPI_TEXT_MODEL=gemini-3.1-flash-lite-preview \
  COMETAPI_IMAGE_MODEL=gemini-3.1-flash-lite-image \
  CLOUDINARY_CLOUD_NAME=your-cloud-name \
  CLOUDINARY_UPLOAD_PRESET=your-unsigned-upload-preset \
  SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

`SUPABASE_URL` is supplied automatically by Supabase Edge Functions. The service role key is used only inside the Edge Function to verify the caller and insert the saved location row.

## Deploy

```bash
supabase functions deploy generate-360-image
```

## Client environment variables

The Vite app only needs public Supabase values for this workflow:

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-public-anon-key
```

CometAPI and Cloudinary credentials should not be exposed with `VITE_` prefixes for production 360 generation.

## Request body

The client sends one of these payloads through `supabase.functions.invoke('generate-360-image', ...)` while the user is signed in:

```json
{
  "location": "1885 မန်းလေးမြို့",
  "userId": "authenticated-user-id",
  "era": "1885",
  "folder": "360-images"
}
```

or for custom prompts:

```json
{
  "customPrompt": "A seamless photorealistic 360-degree equirectangular panorama...",
  "userId": "authenticated-user-id",
  "folder": "360-images"
}
```

The function verifies that the bearer token's user id matches `userId`, then returns the generated image URL, prompt, Cloudinary metadata, and saved Supabase row.
