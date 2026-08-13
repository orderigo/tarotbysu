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


## Production environment checklist

### Vercel environment variables

Set these in Vercel for the web app. They are public browser configuration, so
only `VITE_` values belong here:

```env
VITE_VERTEX_LIVE_PROXY_URL=https://lbgltzyqlmrwgxrewzuc.supabase.co/functions/v1/vertex-gemini-live
VITE_VERTEX_PROJECT_ID=absolute-seer-399419
VITE_VERTEX_LOCATION=us-central1
VITE_GEMINI_LIVE_MODEL=gemini-live-2.5-flash-native-audio
```

Do not set `GOOGLE_SERVICE_ACCOUNT_JSON`, Google OAuth access tokens, or service
account keys in Vercel. Also remove older direct-to-Gemini variables such as
`VITE_GEMINI_API_KEY` and `VITE_GEMINI_LIVE_EPHEMERAL_TOKEN` for this Vertex AI
proxy flow so the deployment does not mix two different Gemini Live connection
paths.

### Supabase Edge Function secrets

Set these as Supabase secrets for the `vertex-gemini-live` function:

```bash
supabase secrets set \
  GOOGLE_CLOUD_PROJECT=absolute-seer-399419 \
  GOOGLE_CLOUD_LOCATION=us-central1 \
  GOOGLE_SERVICE_ACCOUNT_JSON='{"type":"service_account","project_id":"absolute-seer-399419",...}'
```

`GOOGLE_SERVICE_ACCOUNT_JSON` must be the full JSON key for a Google Cloud
service account in the `absolute-seer-399419` project. The JSON must include at
least `client_email` and `private_key`; keep escaped `\n` sequences intact if
you paste a single-line JSON value. The service account needs Vertex AI
permissions, for example `roles/aiplatform.user`, and the Vertex AI API must be
enabled in the same Google Cloud project.

Optional Supabase secret:

```bash
supabase secrets set VERTEX_LIVE_API_VERSION=v1beta1
```

Leave it unset unless Google changes the Live API endpoint version you need to
target; the function defaults to `v1beta1`.

### Required deploy commands

```bash
supabase functions deploy vertex-gemini-live --no-verify-jwt
```

Then redeploy the Vercel app after changing any `VITE_` environment variable.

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


## Known deployment mismatch: `accessToken is not defined`

If Supabase logs show this error:

```text
Vertex AI Gemini Live bridge failed: ReferenceError: accessToken is not defined
    at getVertexWebSocketUrl ...
```

then the deployed Edge Function is running a mismatched version where
`getVertexWebSocketUrl()` tries to use `accessToken` without receiving it as an
argument. The current function takes the OAuth token explicitly as
`oauthAccessToken`, validates it, and passes it from `bridgeToVertex()` after
`getAccessToken()` succeeds. Redeploy the function and verify Supabase shows a
new deployment version:

```bash
supabase functions deploy vertex-gemini-live --no-verify-jwt
```

After redeploy, the same log line should disappear. If the browser still fails,
continue with the WebSocket checklist below.

## Diagnosing browser `WebSocket connection failed` errors

A browser console message like this means the Supabase function did not complete
the WebSocket upgrade, or the function crashed during the upgrade path:

```text
WebSocket connection to 'wss://<project-ref>.supabase.co/functions/v1/vertex-gemini-live?...' failed
```

Check these items in order:

1. Because your HTTPS health check returns `{ "ok": true }`, the function path
   is deployed and the non-WebSocket branch is reachable. Next confirm the
   deployed function has JWT verification disabled for WebSocket upgrades. The browser
   WebSocket API cannot send the Supabase `Authorization` header during the
   upgrade, so a JWT-protected function is rejected by the Supabase gateway
   before this function code runs.
2. Redeploy after changing `supabase/config.toml`; local config changes do not
   affect the hosted function until `supabase functions deploy vertex-gemini-live`
   has completed successfully.
3. Visit the HTTPS version of the function URL in a browser or with curl. A
   healthy deployment returns the JSON health message from the non-WebSocket
   branch. A 401/403 points to JWT/config deployment problems; a 404 points to a
   wrong project ref, path, or undeployed function.
4. If Supabase logs show `GET | 502` only for requests with
   `connection: Upgrade`, redeploy this version of the function. It avoids
   Node-only WebSocket clients because they can crash in the Supabase Edge
   Runtime before the browser receives a `101 Switching Protocols` response.
5. Check Supabase Edge Function logs for `GOOGLE_SERVICE_ACCOUNT_JSON` parsing,
   Google OAuth token exchange, Vertex AI API enablement, model name, location,
   or IAM permission errors. These happen after the browser socket opens and can
   still appear in the console as a generic WebSocket failure.
6. Keep the frontend model value on the GA native-audio model
   `gemini-live-2.5-flash-native-audio`. Older `native-audio-preview` values are
   normalized by the client and function, but using the current model directly
   makes environment mismatches easier to spot.

## What the function does

1. Runs with Supabase JWT verification disabled so browser WebSocket upgrades
   can reach the function.
2. Handles `Upgrade` header casing defensively, then upgrades the browser request to WebSocket with `Deno.upgradeWebSocket()`.
3. Uses `GOOGLE_SERVICE_ACCOUNT_JSON` to mint a Google OAuth access token for
   `https://www.googleapis.com/auth/cloud-platform`.
4. Opens Vertex AI Gemini Live at the regional endpoint:
   `wss://<location>-aiplatform.googleapis.com/ws/google.cloud.aiplatform.v1beta1.LlmBidiService/BidiGenerateContent`.
5. Sends the OAuth token to Vertex AI on the outbound WebSocket URL while
   keeping the Supabase Edge Runtime connection path standards-compatible.
6. Forwards browser `setup`, `client_content`, and `realtime_input.media_chunks`
   audio/video messages to Vertex AI.
7. Forwards Vertex AI `serverContent` responses back to the browser for
   transcription and 24 kHz PCM audio playback.

Supabase recommends keeping WebSocket Edge Functions alive with
`EdgeRuntime.waitUntil()` while the socket remains open; the function follows
that pattern for the browser session.
