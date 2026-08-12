# Supabase Edge Function: Vertex AI Gemini Live proxy

The 360 Tour Mode Voice Agent uses a Supabase Edge Function as the backend
WebSocket proxy for Google Cloud Vertex AI Gemini Live. The browser does **not**
send a Google AI Studio API key, Google OAuth token, or Google service-account
credential directly to Gemini Live. Instead, it opens the Supabase function URL
from `VITE_VERTEX_LIVE_PROXY_URL` and streams Gemini Live JSON envelopes through
that function.

## Function location

```text
supabase/functions/vertex-gemini-live/index.ts
```

## Frontend environment

```env
VITE_VERTEX_LIVE_PROXY_URL=https://your-project-ref.functions.supabase.co/vertex-gemini-live
VITE_VERTEX_PROJECT_ID=your-google-cloud-project-id
VITE_VERTEX_LOCATION=us-central1
VITE_GEMINI_LIVE_MODEL=gemini-2.5-flash-native-audio-preview-09-2025
```

`VITE_VERTEX_LIVE_PROXY_URL` may be `https://` or `wss://`; the client normalizes
HTTP(S) URLs to WebSocket protocols. The client appends `project`, `location`,
and `model` query parameters so the Supabase function can open the matching
Vertex AI Gemini Live session.

## Required Supabase secrets

Set these secrets in the Supabase project before deploying:

```bash
supabase secrets set \
  GOOGLE_CLOUD_PROJECT="your-google-cloud-project-id" \
  GOOGLE_CLOUD_LOCATION="us-central1" \
  GOOGLE_SERVICE_ACCOUNT_JSON='{"type":"service_account", ... }'
```

The Google service account should have permission to call Vertex AI, such as
`roles/aiplatform.user` on the Google Cloud project. Keep the JSON key only in
Supabase secrets; never place it in a `VITE_` environment variable.

## Deploy

```bash
supabase functions deploy vertex-gemini-live
```

## What the function does

1. Upgrades the browser request to WebSocket with `Deno.upgradeWebSocket()`.
2. Uses `GOOGLE_SERVICE_ACCOUNT_JSON` to mint a Google OAuth access token for
   `https://www.googleapis.com/auth/cloud-platform`.
3. Opens Vertex AI Gemini Live at the regional endpoint:
   `wss://<location>-aiplatform.googleapis.com/ws/google.cloud.aiplatform.v1.LlmBidiService/BidiGenerateContent`.
4. Sends the OAuth token in the outbound `Authorization: Bearer <token>` header.
5. Forwards browser `setup`, `client_content`, and `realtime_input.media_chunks`
   audio/video messages to Vertex AI.
6. Forwards Vertex AI `serverContent` responses back to the browser for
   transcription and 24 kHz PCM audio playback.

Supabase recommends keeping WebSocket Edge Functions alive with
`EdgeRuntime.waitUntil()` while the socket remains open; the function follows
that pattern for the browser session.
