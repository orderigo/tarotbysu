# Twilio Phone Integration for AI Voice Agent

This guide explains how to integrate your AI Voice Agent with **Twilio** to enable **phone number connectivity**. Users can call your AI agent directly from any phone!

## 🎯 Overview

The Twilio integration allows your AI Voice Agent to:
- ✅ **Receive phone calls** from any phone number
- ✅ **Make outbound calls** to users
- ✅ **Stream audio in real-time** to Vertex AI
- ✅ **Play AI voice responses** back to callers
- ✅ **Handle multiple concurrent calls**

## 📋 Architecture

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────────┐
│                 │     │                 │     │                     │
│   Phone User    ├───►│   Twilio PSTN   ├───►│   Phone Server       │
│   (+95xxxxxx)   │     │   Network       │     │   (Node.js/Express)   │
└─────────────────┘     └─────────────────┘     └──────────┬───────┘
                                                             │
                                                             ▼
┌─────────────────────────────────────────────────────────────────┐
│                                                             │
│                    Twilio Voice Agent Service                     │
│                                                             │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                                                             │
│  Supabase Edge Function (vertex-gemini-live)                      │
│  - WebSocket bridge to Vertex AI                                   │
│  - Google OAuth token management                                   │
│                                                             │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                                                             │
│  Google Cloud Vertex AI (Gemini Live)                              │
│  - Real-time voice conversation                                     │
│  - Native audio processing                                        │
│                                                             │
└─────────────────────────────────────────────────────────────────┘
```

## 🚀 Quick Start

### Step 1: Sign Up for Twilio

1. Go to [https://www.twilio.com/try-twilio](https://www.twilio.com/try-twilio)
2. Create an account (free trial available)
3. Verify your email and phone number
4. Get your credentials from the Twilio Console

### Step 2: Get a Phone Number

1. In Twilio Console, go to **Phone Numbers → Manage → Buy a Number**
2. Search for a number in your preferred country
3. Click **Buy** (trial accounts get $15 credit)
4. Save the phone number (e.g., +1234567890)

### Step 3: Configure Environment Variables

```bash
# Copy the example file
cp .env.phone.example .env

# Edit .env with your values
nano .env
```

Required variables:
```env
TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=your_auth_token_here
TWILIO_PHONE_NUMBER=+1234567890
VITE_VERTEX_LIVE_PROXY_URL=https://your-project.supabase.co/functions/v1/vertex-gemini-live
VITE_VERTEX_PROJECT_ID=your-google-cloud-project-id
```

### Step 4: Install Dependencies

```bash
npm install
```

### Step 5: Start the Phone Server

```bash
# Development (with hot reload)
npm run dev:phone

# Production
npm run start:phone
```

### Step 6: Configure Twilio Webhooks

1. Go to Twilio Console → Phone Numbers → Manage → Active Numbers
2. Click on your phone number
3. Configure the following:

   **A CALL COMES IN:**
   - Webhook
   - URL: `https://your-domain.com/twiml/voice`
   - Method: `GET`

   **CALL STATUS CHANGES:**
   - Webhook
   - URL: `https://your-domain.com/twiml/status`
   - Method: `POST`

### Step 7: Test Your Setup

```bash
# Make a test call
curl -X POST http://localhost:3001/api/call \
  -H "Content-Type: application/json" \
  -d '{"to": "+15005550006"}'
```

Then call your Twilio number from your phone!

## 📁 Project Structure

```
src/services/phone/
└── TwilioVoiceAgent.js      # Core Twilio voice agent logic

src/server/
├── phoneServer.js          # Main phone server entry point
└── twilioRoutes.js         # TwiML and API routes

docs/
└── TWILIO_PHONE_INTEGRATION.md  # This documentation

Dockerfile.phone            # Docker build for phone server
.env.phone.example          # Environment variables template
package.json                # Updated with Twilio dependencies
```

## 📞 Making Phone Calls

### Outbound Calls

To make a call from your server:

```javascript
import { createTwilioVoiceAgent } from './src/services/phone/TwilioVoiceAgent.js';

const agent = createTwilioVoiceAgent({
  accountSid: process.env.TWILIO_ACCOUNT_SID,
  authToken: process.env.TWILIO_AUTH_TOKEN,
  twilioNumber: process.env.TWILIO_PHONE_NUMBER,
  vertexProxyUrl: process.env.VITE_VERTEX_LIVE_PROXY_URL
});

// Make a call
const call = await agent.makeCall('+959123456789');
console.log('Call SID:', call.callSid);
```

### Inbound Calls

When someone calls your Twilio number:
1. Twilio sends a webhook to `/twiml/voice`
2. Server responds with TwiML to answer the call
3. Audio is streamed to `/twiml/stream`
4. Audio is sent to Vertex AI via WebSocket
5. AI responses are streamed back to the caller

## 🌐 API Endpoints

### TwiML Endpoints (for Twilio)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/twiml/voice` | Initial voice response when call is answered |
| POST | `/twiml/stream` | Handle audio streaming from Twilio |
| POST | `/twiml/process` | Process recorded audio (fallback) |
| GET | `/twiml/ai` | AI processing endpoint |
| POST | `/twiml/status` | Handle call status updates |

### REST API Endpoints (for your app)

| Method | Endpoint | Description | Example |
|--------|----------|-------------|---------|
| POST | `/api/call` | Make outbound call | `{"to": "+959123456789"}` |
| POST | `/api/call/end` | End a call | `{"callSid": "CA123..."}` |
| GET | `/api/calls` | List active calls | - |
| GET | `/api/calls/:callSid` | Get call details | - |
| POST | `/api/sms` | Send SMS | `{"to": "+95...", "message": "Hello"}` |
| GET | `/health` | Health check | - |
| GET | `/api/info` | API information | - |

## 🔌 WebSocket Connection to Vertex AI

The Twilio Voice Agent maintains WebSocket connections to your Vertex AI proxy:

1. **Connection Setup**: When a call starts, a WebSocket connection is opened
2. **Audio Streaming**: Incoming audio is sent to Vertex AI in real-time
3. **Response Handling**: AI responses are processed and sent back to Twilio
4. **Connection Management**: WebSockets are automatically reconnected if needed

### WebSocket Message Format

**Outbound (to Vertex AI):**
```json
{
  "realtime_input": {
    "media_chunks": [{
      "data": "base64_encoded_pcm_audio",
      "mime_type": "audio/pcm;rate=16000"
    }]
  }
}
```

**Inbound (from Vertex AI):**
```json
{
  "serverContent": {
    "inputTranscription": {
      "text": "What the user said"
    },
    "outputTranscription": {
      "text": "AI response text"
    },
    "modelTurn": {
      "parts": [{
        "inlineData": {
          "data": "base64_encoded_ai_audio",
          "mime_type": "audio/pcm;rate=24000"
        }
      }]
    }
  }
}
```

## 🎤 Audio Processing

### Audio Formats

| Component | Format | Sample Rate | Channels | Encoding |
|-----------|--------|-------------|----------|----------|
| Twilio Input | PCM | 8kHz or 16kHz | Mono | 16-bit |
| Vertex AI Input | PCM | 16kHz | Mono | 16-bit |
| Vertex AI Output | PCM | 24kHz | Mono | 16-bit |
| Twilio Output | PCM | 8kHz or 16kHz | Mono | 16-bit |

### Audio Conversion

The system automatically handles audio format conversion:

1. **Twilio → Vertex AI**: Audio is already in PCM format, just needs sample rate adjustment
2. **Vertex AI → Twilio**: Audio needs to be converted from 24kHz to 16kHz or 8kHz

### Streaming vs Recording

The integration supports two modes:

1. **Streaming Mode (Recommended)**
   - Real-time audio streaming
   - Lower latency
   - Better user experience
   - Uses Twilio's Media Streams API

2. **Recording Mode (Fallback)**
   - Record audio, send to AI, play response
   - Higher latency
   - Works with all Twilio accounts
   - Uses standard `<Record>` verb

## 📊 Call Management

### Active Call Tracking

The system tracks all active calls:

```javascript
// Get all active calls
const calls = twilioAgent.getActiveCalls();

// Get specific call details
const callDetails = twilioAgent.getCallDetails('CA123...');

// End a call
await twilioAgent.endCall('CA123...');
```

### Call Status Flow

```
Initiated → Ringing → Answered → In Progress → Completed
                    ↓
                 Failed/Busy/No Answer
```

Status updates are received at `/twiml/status` and processed automatically.

## 💰 Cost Considerations

### Twilio Pricing

| Service | Price (USD) | Notes |
|---------|-------------|-------|
| Phone Number | $1/month | US numbers |
| Inbound Calls | $0.0135/min | US numbers |
| Outbound Calls | $0.0135/min | US numbers |
| SMS | $0.0075/message | US numbers |
| Media Streams | $0.0015/min | Additional |

**Myanmar Pricing:**
- Inbound calls to Myanmar: ~$0.10-$0.30/min
- Outbound calls from US to Myanmar: ~$0.15-$0.40/min
- Check [Twilio Pricing](https://www.twilio.com/voice/pricing) for exact rates

### Vertex AI Pricing

| Model | Price | Notes |
|-------|-------|-------|
| gemini-live-2.5-flash-native-audio | $0.0025/min | Audio input |
| | $0.0075/min | Audio output |

**Total estimated cost per minute:** ~$0.02-$0.05 (Twilio + Vertex AI)

## 🔧 Configuration Options

### TwilioVoiceAgent Configuration

```javascript
const agent = createTwilioVoiceAgent({
  // Required
  accountSid: 'ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  authToken: 'your_auth_token',
  twilioNumber: '+1234567890',
  vertexProxyUrl: 'https://your-project.supabase.co/functions/v1/vertex-gemini-live',
  
  // Optional
  vertexProjectId: 'your-google-cloud-project-id',
  vertexLocation: 'us-central1',
  model: 'gemini-live-2.5-flash-native-audio',
  baseUrl: 'https://your-domain.com',
  
  // Callbacks
  onStatus: (message) => console.log(message),
  onTranscript: (transcript) => console.log(transcript),
  onError: (error) => console.error(error)
});
```

## 🌍 Deployment Options

### Option 1: Coolify (Recommended)

1. **Create `coolify.yml`:**
```yaml
version: 1.0
project:
  name: twilio-voice-agent
  id: twilio-voice-agent

services:
  - name: twilio-voice-agent
    type: node
    build:
      context: .
      dockerfile: Dockerfile.phone
    environment:
      - TWILIO_ACCOUNT_SID=${TWILIO_ACCOUNT_SID}
      - TWILIO_AUTH_TOKEN=${TWILIO_AUTH_TOKEN}
      - TWILIO_PHONE_NUMBER=${TWILIO_PHONE_NUMBER}
      - VITE_VERTEX_LIVE_PROXY_URL=${VITE_VERTEX_LIVE_PROXY_URL}
      - VITE_VERTEX_PROJECT_ID=${VITE_VERTEX_PROJECT_ID}
      - PORT=3001
    ports:
      - 3001:3001
    healthcheck:
      test: ["CMD", "wget", "--no-verbose", "--tries=1", "--spider", "http://localhost:3001/health"]
      interval: 30s
      timeout: 10s
      retries: 3
    restart: unless-stopped
```

2. **Deploy on Coolify:**
```bash
# Add project in Coolify dashboard
# Connect GitHub repository
# Set environment variables
# Deploy!
```

### Option 2: Railway

```bash
# Install Railway CLI
npm install -g @railway/cli

# Login
railway login

# Deploy
railway up
```

### Option 3: Render

1. Create a new **Web Service** on Render
2. Connect your GitHub repository
3. Set environment variables
4. Set build command: `npm install`
5. Set start command: `npm run start:phone`
6. Deploy

### Option 4: Docker Compose (Self-Hosted)

```yaml
# docker-compose.phone.yml
version: '3.8'

services:
  phone-server:
    build:
      context: .
      dockerfile: Dockerfile.phone
    container_name: twilio-voice-agent
    restart: unless-stopped
    ports:
      - "3001:3001"
    environment:
      - TWILIO_ACCOUNT_SID=${TWILIO_ACCOUNT_SID}
      - TWILIO_AUTH_TOKEN=${TWILIO_AUTH_TOKEN}
      - TWILIO_PHONE_NUMBER=${TWILIO_PHONE_NUMBER}
      - VITE_VERTEX_LIVE_PROXY_URL=${VITE_VERTEX_LIVE_PROXY_URL}
      - VITE_VERTEX_PROJECT_ID=${VITE_VERTEX_PROJECT_ID}
      - PORT=3001
      - NODE_ENV=production
    networks:
      - phone-network

networks:
  phone-network:
    driver: bridge
```

Run with:
```bash
docker-compose -f docker-compose.phone.yml up -d
```

### Option 5: Docker Run

```bash
docker build -t twilio-voice-agent -f Dockerfile.phone .

docker run -d \
  -p 3001:3001 \
  -e TWILIO_ACCOUNT_SID=your_sid \
  -e TWILIO_AUTH_TOKEN=your_token \
  -e TWILIO_PHONE_NUMBER=+1234567890 \
  -e VITE_VERTEX_LIVE_PROXY_URL=your_url \
  -e VITE_VERTEX_PROJECT_ID=your_project \
  --name twilio-voice-agent \
  twilio-voice-agent
```

## 📞 Testing Your Integration

### Test with Twilio Test Numbers

Twilio provides test numbers for development:
- US: +15005550006
- UK: +441234567890
- Australia: +61234567890

### Make a Test Call

```bash
# Using curl
curl -X POST http://localhost:3001/api/call \
  -H "Content-Type: application/json" \
  -d '{"to": "+15005550006"}'

# Using Node.js
const response = await fetch('http://localhost:3001/api/call', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ to: '+15005550006' })
});
```

### Test SMS

```bash
curl -X POST http://localhost:3001/api/sms \
  -H "Content-Type: application/json" \
  -d '{"to": "+15005550006", "message": "Hello from AI Voice Agent!"}'
```

### Check Active Calls

```bash
curl http://localhost:3001/api/calls
```

### Check Health

```bash
curl http://localhost:3001/health
```

## 🛡️ Security Considerations

### 1. Authentication

**Problem:** Anyone can make calls through your API.

**Solutions:**
- Add API key authentication
- Implement rate limiting
- Use IP whitelisting
- Validate phone numbers

```javascript
// Example: API key middleware
app.use('/api/*', (req, res, next) => {
  const apiKey = req.headers['x-api-key'];
  if (apiKey !== process.env.API_KEY) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
});
```

### 2. Phone Number Validation

**Problem:** Users might try to call premium rate numbers.

**Solutions:**
- Validate phone number formats
- Block premium rate numbers
- Set call duration limits
- Implement spending limits

```javascript
// Example: Phone number validation
function isValidPhoneNumber(phoneNumber) {
  // Basic E.164 validation
  const e164Regex = /^\+[1-9]\d{1,14}$/;
  if (!e164Regex.test(phoneNumber)) return false;
  
  // Block premium rate numbers (example)
  const premiumPrefixes = ['+976', '+242', '+246'];
  return !premiumPrefixes.some(prefix => phoneNumber.startsWith(prefix));
}
```

### 3. Rate Limiting

**Problem:** Abuse of your API.

**Solutions:**
- Implement rate limiting per IP
- Limit concurrent calls per account
- Set daily call limits

```javascript
import rateLimit from 'express-rate-limit';

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: 'Too many requests from this IP, please try again later'
});

app.use('/api/call', limiter);
```

### 4. HTTPS

**Problem:** Twilio requires HTTPS for webhooks.

**Solutions:**
- Use a reverse proxy (Nginx, Caddy)
- Use a cloud provider with HTTPS
- Use ngrok for local development

### 5. Input Validation

**Problem:** Malicious input can cause issues.

**Solutions:**
- Validate all inputs
- Sanitize outputs
- Use parameterized queries
- Implement input length limits

## 📊 Monitoring and Analytics

### Logging

```javascript
const agent = createTwilioVoiceAgent({
  onStatus: (message) => {
    console.log(`[${new Date().toISOString()}] ${message}`);
    // Send to logging service
    logger.info(message);
  },
  onTranscript: (transcript) => {
    console.log(`[Transcript] ${transcript}`);
    // Save to database
    db.saveTranscript(callSid, transcript);
  },
  onError: (error) => {
    console.error(`[Error] ${error}`);
    // Send to error tracking
    errorTracker.report(error);
  }
});
```

### Metrics to Track

- Total calls (inbound/outbound)
- Call duration
- Successful vs failed calls
- Audio processing time
- Vertex AI response time
- Concurrent calls
- Error rates

### Example: Prometheus Metrics

```javascript
import client from 'prom-client';

const collectDefaultMetrics = client.collectDefaultMetrics;
collectDefaultMetrics();

const callCounter = new client.Counter({
  name: 'twilio_calls_total',
  help: 'Total number of calls',
  labelNames: ['type', 'status']
});

const callDuration = new client.Histogram({
  name: 'twilio_call_duration_seconds',
  help: 'Duration of calls in seconds',
  buckets: [10, 30, 60, 120, 300, 600]
});

// In your call handling code
callCounter.inc({ type: 'inbound', status: 'started' });
// ... later ...
callCounter.inc({ type: 'inbound', status: 'completed' });
callDuration.observe(callDurationInSeconds);
```

## 🔄 Scaling

### Vertical Scaling

- Increase server resources (CPU, RAM)
- Use more powerful instances
- Optimize Node.js performance

### Horizontal Scaling

- Run multiple instances behind a load balancer
- Use Redis for shared state
- Implement session affinity

### Load Balancing

```
┌─────────────┐
│   Load      │
│   Balancer   │  (Nginx, HAProxy, AWS ALB)
└──────┬──────┘
       │
       ├───► Instance 1 (Port 3001)
       ├───► Instance 2 (Port 3001)
       └───► Instance 3 (Port 3001)
```

### Session Management

For horizontal scaling, use Redis to share state:

```javascript
import redis from 'redis';

const client = redis.createClient({
  url: process.env.REDIS_URL
});

// Store active calls in Redis
async function storeCall(callSid, callData) {
  await client.set(`call:${callSid}`, JSON.stringify(callData));
  await client.expire(`call:${callSid}`, 3600); // Expire after 1 hour
}

// Retrieve call from Redis
async function getCall(callSid) {
  const data = await client.get(`call:${callSid}`);
  return data ? JSON.parse(data) : null;
}
```

## 🎓 Best Practices

### 1. Error Handling

```javascript
// Wrap all Twilio operations in try-catch
try {
  const call = await twilioAgent.makeCall(to);
} catch (error) {
  console.error('Call failed:', error);
  // Notify user
  // Retry if appropriate
}
```

### 2. Call Timeout

```javascript
// Set maximum call duration
const MAX_CALL_DURATION = 30 * 60 * 1000; // 30 minutes

// Check call duration periodically
setInterval(() => {
  const calls = twilioAgent.getActiveCalls();
  calls.forEach(async (call) => {
    if (call.duration > MAX_CALL_DURATION) {
      await twilioAgent.endCall(call.sid);
    }
  });
}, 60000); // Check every minute
```

### 3. Audio Quality

- Use appropriate sample rates
- Handle audio compression
- Monitor audio latency
- Test with different codecs

### 4. User Experience

- Provide clear instructions
- Handle errors gracefully
- Give feedback during processing
- Support multiple languages

### 5. Cost Control

- Set spending limits
- Monitor usage
- Alert on high costs
- Implement call duration limits

## 🔗 Related Resources

- [Twilio Documentation](https://www.twilio.com/docs)
- [Twilio Voice API](https://www.twilio.com/docs/voice)
- [Twilio Media Streams](https://www.twilio.com/docs/voice/streams)
- [Twilio TwiML](https://www.twilio.com/docs/voice/twiml)
- [Vertex AI Documentation](https://cloud.google.com/vertex-ai/docs)
- [Supabase Edge Functions](https://supabase.com/docs/guides/functions)

## 📝 Changelog

| Version | Date | Changes |
|---------|------|---------|
| 1.0.0 | 2024-XX-XX | Initial release |

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Write tests
5. Submit a pull request

## 📄 License

This integration is part of the 8thwall project and follows its licensing terms.

---

## 🆘 Troubleshooting

### Common Issues and Solutions

| Issue | Cause | Solution |
|-------|-------|----------|
| **Call fails with "Not authorized"** | Trial account limitation | Upgrade to paid account or verify number |
| **WebSocket connection failed** | Vertex AI proxy not deployed | Deploy vertex-gemini-live function |
| **No audio received** | Microphone not accessible | Check browser permissions |
| **Audio quality poor** | Network latency | Use closer Twilio region |
| **Call drops after 5 minutes** | Trial account limit | Upgrade to paid account |
| **Twilio can't reach webhook** | HTTPS required | Use HTTPS or ngrok |
| **Authentication failed** | Invalid credentials | Check TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN |

### Debugging Tips

1. **Check server logs:**
```bash
docker logs twilio-voice-agent
```

2. **Test webhook locally:**
```bash
# Use ngrok for local testing
ngrok http 3001

# Then set Twilio webhook to:
# https://your-ngrok-url.ngrok.io/twiml/voice
```

3. **Check Twilio logs:**
- Go to Twilio Console → Monitor → Logs
- Filter by your phone number

4. **Test with Twilio CLI:**
```bash
# Install Twilio CLI
npm install -g twilio-cli

# Login
twilio login

# Make a test call
twilio calls:create --url http://your-server.com/twiml/voice --to +15005550006 --from +1234567890
```

### Twilio Error Codes

| Code | Meaning | Solution |
|------|---------|----------|
| 30001 | Queue overflow | Retry later |
| 30002 | Unknown destination | Check phone number |
| 30003 | Unreachable destination | Check network |
| 30004 | Busy | Retry later |
| 30005 | No answer | Retry or leave voicemail |
| 30006 | Call rejected | User declined call |
| 30007 | Number not in service | Check phone number |
| 30008 | Carrier violation | Contact Twilio support |

---

**Need Help?**

1. Check this documentation
2. Review the [Troubleshooting](#troubleshooting) section
3. Check Twilio Console logs
4. Create an issue in the repository
5. Join the community discussion

**Happy Calling!** 📞🚀
