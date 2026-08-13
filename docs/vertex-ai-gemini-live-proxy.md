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
VITE_VERTEX_LIVE_PROXY_URL=https://your-project-ref.supabase.co/functions/v1/vertex-gemini-live
VITE_VERTEX_PROJECT_ID=your-google-cloud-project-id
VITE_VERTEX_LOCATION=us-central1
VITE_GEMINI_LIVE_MODEL=gemini-live-2.5-flash-native-audio
```

`VITE_VERTEX_LIVE_PROXY_URL` may be `https://` or `wss://`; the client normalizes
HTTP(S) URLs to WebSocket protocols. Use the standard Supabase Edge Functions
route: `https://<project-ref>.supabase.co/functions/v1/vertex-gemini-live`. Do
not configure the app to call `https://<project-ref>.supabase.co/vertex-gemini-live`
directly because that skips the `/functions/v1/<function-name>` route. If an
older `functions.supabase.co` host is supplied, the client rewrites it back to
`wss://<project-ref>.supabase.co/functions/v1/vertex-gemini-live` before opening
the WebSocket. The client appends `project`, `location`, and `model` query
parameters so the Supabase function can open the matching Vertex AI Gemini Live
session.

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

The WebSocket handshake is started by the browser `WebSocket` API, which cannot
attach the Supabase `Authorization` header that JWT-verified Edge Functions
expect. Keep JWT verification disabled for this function (configured in
`supabase/config.toml`) or deploy it with `--no-verify-jwt`; otherwise the
Supabase gateway rejects the upgrade before `Deno.upgradeWebSocket()` runs and
the browser only reports a generic WebSocket connection failure.

## What the function does

1. Runs with Supabase JWT verification disabled so browser WebSocket upgrades
   can reach the function.
2. Handles `Upgrade` header casing defensively, then upgrades the browser request to WebSocket with `Deno.upgradeWebSocket()`.
3. Uses `GOOGLE_SERVICE_ACCOUNT_JSON` to mint a Google OAuth access token for
   `https://www.googleapis.com/auth/cloud-platform`.
4. Opens Vertex AI Gemini Live at the regional endpoint:
   `wss://<location>-aiplatform.googleapis.com/ws/google.cloud.aiplatform.v1beta1.LlmBidiService/BidiGenerateContent`.
5. Sends the OAuth token to Vertex AI on the outbound WebSocket URL because
   the Edge Runtime WebSocket constructor does not support custom upgrade
   headers reliably.
6. Forwards browser `setup`, `client_content`, and `realtime_input.media_chunks`
   audio/video messages to Vertex AI.
7. Forwards Vertex AI `serverContent` responses back to the browser for
   transcription and 24 kHz PCM audio playback.

Supabase recommends keeping WebSocket Edge Functions alive with
`EdgeRuntime.waitUntil()` while the socket remains open; the function follows
that pattern for the browser session.
