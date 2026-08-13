const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS'
};

const DEFAULT_LOCATION = 'us-central1';
const DEFAULT_MODEL = 'gemini-live-2.5-flash-native-audio';
const DEFAULT_VERTEX_API_VERSION = 'v1beta1';
const OAUTH_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const OAUTH_SCOPE = 'https://www.googleapis.com/auth/cloud-platform';

type ServiceAccount = {
  client_email: string;
  private_key: string;
};

type CachedToken = {
  accessToken: string;
  expiresAt: number;
};

let cachedToken: CachedToken | null = null;

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json'
    }
  });
}

function base64UrlEncode(value: string | ArrayBuffer) {
  const bytes = typeof value === 'string'
    ? new TextEncoder().encode(value)
    : new Uint8Array(value);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function pemToArrayBuffer(pem: string) {
  const base64 = pem
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\s/g, '');
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

async function signJwt(serviceAccount: ServiceAccount) {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'RS256', typ: 'JWT' };
  const payload = {
    iss: serviceAccount.client_email,
    scope: OAUTH_SCOPE,
    aud: OAUTH_TOKEN_URL,
    iat: now,
    exp: now + 3600
  };
  const unsigned = `${base64UrlEncode(JSON.stringify(header))}.${base64UrlEncode(JSON.stringify(payload))}`;
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToArrayBuffer(serviceAccount.private_key),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned));
  return `${unsigned}.${base64UrlEncode(signature)}`;
}

function getServiceAccount() {
  const raw = Deno.env.get('GOOGLE_SERVICE_ACCOUNT_JSON');
  if (!raw) throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON Supabase secret is not configured.');
  const serviceAccount = JSON.parse(raw) as ServiceAccount;
  serviceAccount.private_key = serviceAccount.private_key?.replace(/\\n/g, '\n');
  if (!serviceAccount.client_email || !serviceAccount.private_key) {
    throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON must include client_email and private_key.');
  }
  return serviceAccount;
}

async function getAccessToken() {
  if (cachedToken && cachedToken.expiresAt - 60_000 > Date.now()) return cachedToken.accessToken;
  const assertion = await signJwt(getServiceAccount());
  const response = await fetch(OAUTH_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion
    })
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.access_token) {
    throw new Error(`Google OAuth token exchange failed (${response.status}): ${data?.error_description || data?.error || response.statusText}`);
  }
  cachedToken = {
    accessToken: data.access_token,
    expiresAt: Date.now() + Number(data.expires_in || 3600) * 1000
  };
  return cachedToken.accessToken;
}

function normalizeLiveModel(model: string) {
  return model.includes('native-audio-preview') ? DEFAULT_MODEL : model;
}

function getVertexWebSocketUrl(location: string, accessToken: string) {
  const apiVersion = Deno.env.get('VERTEX_LIVE_API_VERSION') || DEFAULT_VERTEX_API_VERSION;
  const apiHost = location && location !== 'global'
    ? `${location}-aiplatform.googleapis.com`
    : 'aiplatform.googleapis.com';
  const vertexUrl = new URL(`wss://${apiHost}/ws/google.cloud.aiplatform.${apiVersion}.LlmBidiService/BidiGenerateContent`);
  // Supabase Edge Runtime has historically rejected the non-standard
  // WebSocket constructor headers option during the HTTP upgrade path, which
  // surfaces to the browser as an empty 502. Google accepts OAuth bearer tokens
  // in the access_token query parameter for WebSocket handshakes, so keep the
  // outbound connection standards-compatible and avoid crashing the function
  // before the browser receives a 101 Switching Protocols response.
  vertexUrl.searchParams.set('access_token', accessToken);
  return vertexUrl.toString();
}

function closeBoth(browserSocket: WebSocket, vertexSocket?: WebSocket, code = 1000, reason = 'closed') {
  try { if (browserSocket.readyState === WebSocket.OPEN) browserSocket.close(code, reason); } catch (_error) { /* noop */ }
  try { if (vertexSocket?.readyState === WebSocket.OPEN) vertexSocket.close(code, reason); } catch (_error) { /* noop */ }
}

async function bridgeToVertex(browserSocket: WebSocket, url: URL) {
  const location = url.searchParams.get('location') || Deno.env.get('GOOGLE_CLOUD_LOCATION') || DEFAULT_LOCATION;
  const model = normalizeLiveModel(url.searchParams.get('model') || DEFAULT_MODEL);
  const project = url.searchParams.get('project') || Deno.env.get('GOOGLE_CLOUD_PROJECT') || '';
  const accessToken = await getAccessToken();
  const vertexUrl = getVertexWebSocketUrl(location, accessToken);
  const vertexSocket = new WebSocket(vertexUrl);

  const pendingBrowserMessages: string[] = [];
  let vertexReady = false;

  const normalizeSetupModel = (raw: string) => {
    try {
      const message = JSON.parse(raw);
      if (message?.setup && project && !message.setup.model?.startsWith?.('projects/')) {
        message.setup.model = `projects/${project}/locations/${location}/publishers/google/models/${model}`;
        return JSON.stringify(message);
      }
    } catch (_error) { /* pass through non-JSON messages */ }
    return raw;
  };

  browserSocket.onmessage = (event) => {
    const raw = typeof event.data === 'string' ? event.data : String(event.data);
    const outbound = normalizeSetupModel(raw);
    if (!vertexReady) pendingBrowserMessages.push(outbound);
    else vertexSocket.send(outbound);
  };
  browserSocket.onclose = () => closeBoth(browserSocket, vertexSocket);
  browserSocket.onerror = () => closeBoth(browserSocket, vertexSocket, 1011, 'Browser websocket error');

  vertexSocket.onopen = () => {
    vertexReady = true;
    while (pendingBrowserMessages.length > 0) vertexSocket.send(pendingBrowserMessages.shift()!);
  };
  vertexSocket.onmessage = (event) => {
    if (browserSocket.readyState === WebSocket.OPEN) browserSocket.send(event.data);
  };
  vertexSocket.onclose = (event) => closeBoth(browserSocket, vertexSocket, event.code || 1000, event.reason || 'Vertex AI websocket closed');
  vertexSocket.onerror = () => {
    if (browserSocket.readyState === WebSocket.OPEN) {
      browserSocket.send(JSON.stringify({ error: 'Vertex AI websocket error. Verify the model name, location, API enablement, and service account IAM permissions.' }));
    }
    closeBoth(browserSocket, vertexSocket, 1011, 'Vertex AI websocket error');
  };
}

async function handleRequest(req: Request) {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const upgrade = req.headers.get('upgrade') || '';
  if (upgrade.toLowerCase() !== 'websocket') {
    return jsonResponse({
      ok: true,
      message: 'Use WebSocket to connect this Supabase Edge Function to Vertex AI Gemini Live.'
    });
  }

  const { socket, response } = Deno.upgradeWebSocket(req);
  const session = new Promise<void>((resolve) => {
    socket.onopen = () => {
      bridgeToVertex(socket, new URL(req.url)).catch((error) => {
        console.error('Vertex AI Gemini Live bridge failed:', error);
        if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ error: error.message || String(error) }));
        closeBoth(socket, undefined, 1011, 'Vertex AI bridge failed');
      });
    };
    socket.onclose = () => resolve();
    socket.onerror = () => resolve();
  });

  EdgeRuntime.waitUntil(session);
  return response;
}

export default {
  fetch: handleRequest
};
