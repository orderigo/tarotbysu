# Telegram AI Voice Agent Integration

This document describes how to integrate the AI Voice Agent with Telegram to create a voice-enabled chatbot.

## 🎯 Overview

The Telegram AI Voice Agent allows users to have natural voice conversations through Telegram using:
- **Vertex AI Gemini Live** for real-time voice AI
- **Supabase Edge Function** as the proxy bridge
- **Telegram Bot API** for messaging

## 📋 Architecture

```
┌─────────────────┐     ┌─────────────────────────────┐     ┌─────────────────────┐
│                 │     │                             │     │                     │
│  Telegram User  ├───►│  Telegram Bot API            ├───►│  Webhook Server      │
│                 │     │                             │     │                     │
└─────────────────┘     └─────────────────────────────┘     └──────────┬───────┘
                                                                     │
                                                                     ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                                                                             │
│                     Telegram Voice Agent Service                          │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                                                                             │
│  Supabase Edge Function (vertex-gemini-live)                              │
│  - Handles WebSocket connections                                           │
│  - Manages Google OAuth tokens                                            │
│  - Bridges to Vertex AI Gemini Live                                       │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                                                                             │
│  Google Cloud Vertex AI (Gemini Live)                                     │
│  - Real-time voice conversation                                            │
│  - Native audio processing                                                 │
│  - Multi-turn dialogue                                                     │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

## 🚀 Quick Start

### 1. Create a Telegram Bot

1. Open Telegram and search for **@BotFather**
2. Send `/newbot` command
3. Follow the prompts to create your bot
4. Save the **Bot Token** (e.g., `123456789:ABCdefGHIjklMNOpqrsTUVwxyz`)

### 2. Set Up Environment Variables

Create a `.env` file in your project root:

```env
# Telegram Configuration
TELEGRAM_BOT_TOKEN=your_bot_token_from_botfather
TELEGRAM_WEBHOOK_URL=https://your-domain.com/webhook

# Vertex AI Configuration (same as existing setup)
VITE_VERTEX_LIVE_PROXY_URL=https://your-project-ref.supabase.co/functions/v1/vertex-gemini-live
VITE_VERTEX_PROJECT_ID=your-google-cloud-project-id
VITE_VERTEX_LOCATION=us-central1
VITE_GEMINI_LIVE_MODEL=gemini-live-2.5-flash-native-audio

# Server Configuration
PORT=3000
```

### 3. Install Dependencies

```bash
npm install express body-parser
```

### 4. Create the Server Entry Point

Create `src/server/telegramServer.js`:

```javascript
import { createTelegramWebhookServer } from '../services/telegram/TelegramWebhookServer.js';

const server = createTelegramWebhookServer({
  port: process.env.PORT || 3000,
  botToken: process.env.TELEGRAM_BOT_TOKEN,
  vertexProxyUrl: process.env.VITE_VERTEX_LIVE_PROXY_URL,
  vertexProjectId: process.env.VITE_VERTEX_PROJECT_ID,
  vertexLocation: process.env.VITE_VERTEX_LOCATION,
  model: process.env.VITE_GEMINI_LIVE_MODEL
});

// Start the server
server.start().then(() => {
  console.log('Telegram Voice Agent server is running!');
}).catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});

// Handle graceful shutdown
process.on('SIGTERM', async () => {
  await server.stop();
  process.exit(0);
});

process.on('SIGINT', async () => {
  await server.stop();
  process.exit(0);
});
```

### 5. Update package.json

Add a new script:

```json
{
  "scripts": {
    "start:telegram": "node src/server/telegramServer.js",
    "dev:telegram": "nodemon src/server/telegramServer.js"
  }
}
```

### 6. Set Up Webhook

After deploying your server, set the webhook:

```bash
# Using curl
curl -X POST \
  -H "Content-Type: application/json" \
  -d '{"url": "https://your-domain.com/webhook"}' \
  https://your-domain.com/set-webhook

# Or use the Telegram API directly
curl -X POST \
  "https://api.telegram.org/botYOUR_BOT_TOKEN/setWebhook?url=https://your-domain.com/webhook"
```

### 7. Start the Server

```bash
# Development
npm run dev:telegram

# Production
npm run start:telegram
```

## 🤖 Bot Commands

| Command | Description |
|---------|-------------|
| `/start` | Welcome message with instructions |
| `/help` | Show help information |
| `/voice` or `/start_voice` | Start a voice conversation session |
| `/end` or `/stop` | End the current voice session |
| `/status` | Show current session status |

## 🎤 Voice Conversation Flow

1. **User sends voice message** to the bot
2. **Bot downloads** the OGG voice file from Telegram servers
3. **Bot converts** OGG to PCM 16kHz format
4. **Bot sends** PCM audio to Vertex AI via WebSocket
5. **Vertex AI processes** the audio and generates a response
6. **Bot receives** the AI's voice response (PCM 24kHz)
7. **Bot converts** PCM to OGG format
8. **Bot sends** voice response back to the user

## 📁 Project Structure

```
src/services/telegram/
├── TelegramVoiceAgent.js    # Core Telegram voice agent logic
└── TelegramWebhookServer.js # Express server for webhook handling

src/server/
└── telegramServer.js        # Server entry point

docs/
└── TELEGRAM_VOICE_AGENT.md  # This documentation
```

## 🔧 Configuration Options

### TelegramVoiceAgent Configuration

```javascript
const agent = createTelegramVoiceAgent({
  // Required
  botToken: 'your_telegram_bot_token',
  vertexProxyUrl: 'https://your-project.supabase.co/functions/v1/vertex-gemini-live',
  
  // Optional
  vertexProjectId: 'your-google-cloud-project-id',
  vertexLocation: 'us-central1',
  model: 'gemini-live-2.5-flash-native-audio',
  
  // Callbacks
  onStatus: (message) => console.log(message),
  onTranscript: (transcript) => console.log(transcript),
  onError: (error) => console.error(error)
});
```

### TelegramWebhookServer Configuration

```javascript
const server = createTelegramWebhookServer({
  port: 3000,
  botToken: 'your_telegram_bot_token',
  vertexProxyUrl: 'https://your-project.supabase.co/functions/v1/vertex-gemini-live',
  webhookPath: '/webhook',  // Default: /webhook
  vertexProjectId: 'your-google-cloud-project-id',
  vertexLocation: 'us-central1',
  model: 'gemini-live-2.5-flash-native-audio'
});
```

## 🌐 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/health` | Health check |
| POST | `/webhook` | Telegram webhook handler |
| POST | `/set-webhook` | Set Telegram webhook |
| POST | `/delete-webhook` | Delete Telegram webhook |
| GET | `/bot-info` | Get bot information |
| POST | `/start-voice/:chatId` | Start voice session |
| POST | `/end-voice/:chatId` | End voice session |
| GET | `/sessions` | List active sessions |

## 🔄 Audio Format Conversion

### Telegram Voice Message Format
- **Format**: OGG (Opus codec)
- **Sample Rate**: 48kHz (typically)
- **Channels**: Mono

### Vertex AI Expected Format
- **Format**: PCM (Raw)
- **Sample Rate**: 16kHz
- **Bits per Sample**: 16-bit
- **Channels**: Mono
- **Endianness**: Little-endian

### Conversion Requirements

The Telegram Voice Agent needs to convert between these formats:

1. **Telegram → Vertex AI**: OGG → PCM 16kHz
2. **Vertex AI → Telegram**: PCM 24kHz → OGG

### Recommended Libraries

For production use, install these libraries:

```bash
npm install opus-decoder opus-encoder lame ffmpeg.js
```

### Example Conversion Code

```javascript
import { OpusDecoder } from 'opus-decoder';
import { OpusEncoder } from 'opus-encoder';

// Convert OGG (Opus) to PCM 16kHz
async function oggToPcm16k(oggBuffer) {
  const decoder = new OpusDecoder(48000, 1); // Telegram uses 48kHz
  const pcm48k = decoder.decode(oggBuffer);
  
  // Downsample to 16kHz
  return downsampleBuffer(pcm48k, 48000, 16000);
}

// Convert PCM 24kHz to OGG (Opus)
async function pcm24kToOgg(pcmBuffer) {
  const encoder = new OpusEncoder(24000, 1);
  return encoder.encode(pcmBuffer);
}
```

## 📊 Monitoring and Logging

### Status Callbacks

```javascript
const agent = createTelegramVoiceAgent({
  onStatus: (message) => {
    console.log(`[${new Date().toISOString()}] ${message}`);
    // Send to logging service
    // analytics.track('voice_agent_status', { message });
  },
  onTranscript: (transcript) => {
    console.log(`[Transcript] ${transcript}`);
    // Save conversation history
    // database.saveTranscript(chatId, transcript);
  },
  onError: (error) => {
    console.error(`[Error] ${error}`);
    // Send error alert
    // alertService.sendError(error);
  }
});
```

### Metrics to Track

- Active sessions
- Messages processed
- Voice messages received/sent
- Average response time
- Error rates
- Session duration

## 🛡️ Security Considerations

### 1. Bot Token Protection
- Never commit bot token to version control
- Use environment variables
- Consider using a secrets manager in production

### 2. Webhook Security
- Use HTTPS (required by Telegram)
- Validate incoming requests
- Implement rate limiting
- Use a secret token for additional security

### 3. User Privacy
- Don't store voice messages without consent
- Comply with GDPR and other privacy regulations
- Allow users to delete their data

### 4. API Rate Limits
- Telegram has rate limits (30 messages/second)
- Implement request queuing
- Handle rate limit errors gracefully

## 🚨 Error Handling

### Common Errors and Solutions

| Error | Cause | Solution |
|-------|-------|----------|
| `401 Unauthorized` | Invalid bot token | Check your bot token |
| `404 Not Found` | Webhook not set | Set the webhook URL |
| `WebSocket connection failed` | Vertex AI proxy down | Check Supabase function |
| `Cannot open Vertex AI websocket` | Missing OAuth token | Check GOOGLE_SERVICE_ACCOUNT_JSON |
| `Audio conversion failed` | Format mismatch | Install proper codecs |

### Error Recovery

```javascript
// In your server
server.app.use((err, req, res, next) => {
  console.error('Error:', err);
  
  // Send error to monitoring
  monitoring.reportError(err);
  
  // Respond to Telegram
  res.status(500).json({ 
    status: 'error', 
    message: 'An error occurred. Please try again.' 
  });
});
```

## 📈 Performance Optimization

### 1. Caching
- Cache frequently used responses
- Cache converted audio formats
- Cache WebSocket connections (if possible)

### 2. Connection Pooling
- Reuse WebSocket connections for the same chat
- Implement connection pooling for Vertex AI

### 3. Batch Processing
- Process multiple messages in batches
- Use async/await efficiently
- Avoid blocking operations

### 4. Memory Management
- Clean up audio buffers after use
- Limit conversation history size
- Implement garbage collection

## 🔄 Deployment Options

### Option 1: Standalone Server

```bash
# Start the server
node src/server/telegramServer.js

# Use PM2 for process management
pm2 start src/server/telegramServer.js --name telegram-voice-agent
pm2 save
pm2 startup
```

### Option 2: Docker Container

Create `Dockerfile`:

```dockerfile
FROM node:18-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .

EXPOSE 3000

CMD ["node", "src/server/telegramServer.js"]
```

Build and run:

```bash
# Build
docker build -t telegram-voice-agent .

# Run
docker run -d \
  -p 3000:3000 \
  -e TELEGRAM_BOT_TOKEN=your_token \
  -e VITE_VERTEX_LIVE_PROXY_URL=your_url \
  --name telegram-voice-agent \
  telegram-voice-agent
```

### Option 3: Serverless (Vercel/Netlify)

Create `api/telegram-webhook.js`:

```javascript
import { createTelegramVoiceAgent } from '../../src/services/telegram/TelegramVoiceAgent.js';

const agent = createTelegramVoiceAgent({
  botToken: process.env.TELEGRAM_BOT_TOKEN,
  vertexProxyUrl: process.env.VITE_VERTEX_LIVE_PROXY_URL,
  vertexProjectId: process.env.VITE_VERTEX_PROJECT_ID,
  vertexLocation: process.env.VITE_VERTEX_LOCATION,
  model: process.env.VITE_GEMINI_LIVE_MODEL
});

export default async function handler(req, res) {
  if (req.method === 'POST') {
    try {
      const update = req.body;
      await agent.processUpdate(update);
      res.status(200).json({ status: 'ok' });
    } catch (error) {
      console.error('Error:', error);
      res.status(500).json({ status: 'error', message: error.message });
    }
  } else {
    res.status(405).json({ error: 'Method not allowed' });
  }
}
```

## 📚 Examples

### Example 1: Simple Text Response

```javascript
// In TelegramVoiceAgent.js
async processTextMessage(chatId, text) {
  await this.sendChatAction(chatId, 'typing');
  
  // Simple echo
  const response = `You said: "${text}"`;
  
  await this.sendMessage(chatId, response);
  this.onTranscript(`User: ${text}\nBot: ${response}`);
}
```

### Example 2: Voice Message Handling

```javascript
// In TelegramVoiceAgent.js
async processVoiceMessage(chatId, voiceMessage) {
  await this.sendChatAction(chatId, 'record_voice');
  
  try {
    // Get file
    const fileId = voiceMessage.voice.file_id;
    const fileResponse = await fetch(`${this.telegramApiUrl}/getFile?file_id=${fileId}`);
    const fileData = await fileResponse.json();
    
    // Download
    const fileUrl = `https://api.telegram.org/file/bot${this.botToken}/${fileData.result.file_path}`;
    const audioResponse = await fetch(fileUrl);
    const oggBuffer = await audioResponse.arrayBuffer();
    
    // Convert to PCM 16kHz
    const pcmBuffer = await this.oggToPcm16k(oggBuffer);
    
    // Send to Vertex AI (simplified)
    const response = await this.sendToVertexAI(chatId, pcmBuffer);
    
    // Send response back
    if (response.audio) {
      const oggResponse = await this.pcm24kToOgg(response.audio);
      await this.sendVoice(chatId, oggResponse);
    }
    
  } catch (error) {
    this.onError(`Voice processing error: ${error.message}`);
    await this.sendMessage(chatId, '❌ Error processing voice. Please try again.');
  }
}
```

### Example 3: Custom Commands

```javascript
// In TelegramVoiceAgent.js
async handleCommand(chatId, command) {
  const cmd = command.split(' ')[0].toLowerCase();
  const args = command.split(' ').slice(1);

  switch (cmd) {
    case '/greet':
      await this.sendMessage(chatId, `Hello, ${args[0] || 'there'}!`);
      break;
    
    case '/weather':
      // Integrate with weather API
      const weather = await this.getWeather(args[0] || 'Yangon');
      await this.sendMessage(chatId, weather);
      break;
    
    case '/translate':
      const text = args.join(' ');
      const translation = await this.translate(text, 'mm', 'en');
      await this.sendMessage(chatId, translation);
      break;
    
    default:
      await this.sendMessage(chatId, `Unknown command: ${cmd}`);
  }
}
```

## 🎓 Best Practices

### 1. User Experience
- Provide clear instructions
- Handle errors gracefully
- Give feedback during processing
- Support both voice and text

### 2. Code Organization
- Separate concerns (agent vs server)
- Use dependency injection
- Write unit tests
- Document your code

### 3. Performance
- Optimize audio conversion
- Use streaming where possible
- Implement caching
- Monitor resource usage

### 4. Security
- Validate all inputs
- Sanitize outputs
- Use HTTPS everywhere
- Protect sensitive data

## 🔗 Related Resources

- [Telegram Bot API Documentation](https://core.telegram.org/bots/api)
- [Vertex AI Gemini Live Documentation](https://cloud.google.com/vertex-ai/generative-ai/docs/live)
- [Supabase Edge Functions](https://supabase.com/docs/guides/functions)
- [Three.js Documentation](https://threejs.org/docs/)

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

**Need Help?**

If you encounter any issues or have questions:

1. Check the [Troubleshooting](#troubleshooting) section
2. Review the [Error Handling](#error-handling) guide
3. Create an issue in the repository
4. Join the community discussion

**Happy Coding!** 🚀
