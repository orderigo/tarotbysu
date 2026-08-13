# 🚀 Combined Deployment Guide: AI Voice Agent Integrations

**Complete deployment guide for all AI Voice Agent integrations**
- ✅ **Web App** (360 Panorama Viewer + Voice Agent)
- ✅ **Telegram Bot** (Voice messages via Telegram)
- ✅ **Phone System** (Twilio phone calls)
- ✅ **Myanmar-Specific Support** (Language, local numbers, optimization)

---

## 📋 Table of Contents

1. [🎯 Overview](#-overview)
2. [📦 Prerequisites](#-prerequisites)
3. [🌐 Architecture Overview](#-architecture-overview)
4. [📁 Project Structure](#-project-structure)
5. [🚀 Deployment Options](#-deployment-options)
6. [📞 Phone Integration (Twilio)](#-phone-integration-twilio)
7. [🤖 Telegram Integration](#-telegram-integration)
8. [🌐 Web App Integration](#-web-app-integration)
9. [🇲🇲 Myanmar-Specific Configuration](#-myanmar-specific-configuration)
10. [🎯 Combined Deployment Scenarios](#-combined-deployment-scenarios)
11. [📊 Monitoring and Maintenance](#-monitoring-and-maintenance)
12. [🔧 Troubleshooting](#-troubleshooting)
13. [💰 Cost Optimization for Myanmar](#-cost-optimization-for-myanmar)

---

## 🎯 Overview

This guide covers deploying **all three AI Voice Agent integrations** together:

| Integration | Purpose | User Interaction | Best For |
|-------------|---------|------------------|----------|
| **Web App** | 360 Panorama + Voice | Browser microphone | Interactive tours, web users |
| **Telegram** | Voice messages | Telegram app | Mobile users, existing Telegram audience |
| **Phone** | Phone calls | Any phone | Traditional users, no app needed |

**All three share the same Vertex AI backend** via your Supabase Edge Function proxy.

---

## 📦 Prerequisites

### Required Accounts

| Service | Purpose | Free Tier | Myanmar Support |
|---------|---------|-----------|-----------------|
| **Google Cloud** | Vertex AI | $300 credit | ✅ Yes |
| **Supabase** | Edge Functions | Free | ✅ Yes |
| **Twilio** | Phone calls | $15 credit | ✅ Yes (limited) |
| **Telegram** | Bot platform | Free | ✅ Yes |
| **Coolify/Railway/Render** | Hosting | Free tier | ✅ Yes |

### Required Information

```bash
# Google Cloud
GOOGLE_CLOUD_PROJECT_ID=your-project-id
GOOGLE_SERVICE_ACCOUNT_JSON='{"type":"service_account",...}'
GOOGLE_CLOUD_LOCATION=us-central1  # or asia-southeast1 for Myanmar

# Supabase
SUPABASE_PROJECT_REF=your-project-ref
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_ANON_KEY=your-anon-key

# Twilio (for Phone)
TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=your-auth-token
TWILIO_PHONE_NUMBER=+1234567890  # or Myanmar number if available

# Telegram (for Telegram Bot)
TELEGRAM_BOT_TOKEN=123456789:ABCdefGHIjklMNOpqrsTUVwxyz

# Vertex AI
VITE_VERTEX_LIVE_PROXY_URL=https://your-project-ref.supabase.co/functions/v1/vertex-gemini-live
VITE_VERTEX_PROJECT_ID=your-google-cloud-project-id
VITE_VERTEX_LOCATION=us-central1  # or asia-southeast1
VITE_GEMINI_LIVE_MODEL=gemini-live-2.5-flash-native-audio
```

---

## 🌐 Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                                                                             │
│                           AI VOICE AGENT SYSTEM                               │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                                                                             │
│                    VERTEX AI PROXY (Supabase Edge Function)                   │
│                    supabase/functions/vertex-gemini-live/index.ts               │
│                                                                             │
│  - Handles WebSocket connections to Vertex AI                                │
│  - Manages Google OAuth tokens                                                   │
│  - Bridges all integrations to Gemini Live                                      │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
         │                      │                      │
         ▼                      ▼                      ▼
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│                 │    │                 │    │                 │
│   WEB APP       │    │  TELEGRAM BOT    │    │   PHONE SYSTEM   │
│   (Browser)     │    │  (Telegram API)  │    │   (Twilio API)   │
│                 │    │                 │    │                 │
│ - 360 Tour     │    │ - Voice Messages │    │ - Phone Calls   │
│ - Voice Agent  │    │ - Text Chat      │    │ - SMS           │
│ - Mic Input    │    │ - Commands       │    │ - Call Status    │
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │                      │                      │
         ▼                      ▼                      ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                                                                             │
│                           USERS                                                │
│                                                                             │
│  ┌─────────────┐    ┌─────────────┐    ┌─────────────┐                    │
│  │   Browser    │    │   Telegram   │    │    Phone     │                    │
│  │   Users      │    │   Users      │    │   Users      │                    │
│  └─────────────┘    └─────────────┘    └─────────────┘                    │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 📁 Project Structure

```
orderigo/8thwall/
├── src/
│   ├── app.js                          # Main web app
│   ├── services/
│   │   ├── geminiLiveVoiceAgent.js     # Core voice agent
│   │   ├── telegram/
│   │   │   ├── TelegramVoiceAgent.js   # Telegram integration
│   │   │   └── TelegramWebhookServer.js # Telegram server
│   │   └── phone/
│   │       └── TwilioVoiceAgent.js     # Phone integration
│   └── server/
│       ├── telegramServer.js          # Telegram server entry
│       ├── phoneServer.js              # Phone server entry
│       └── twilioRoutes.js             # Twilio routes
├── supabase/
│   └── functions/
│       └── vertex-gemini-live/
│           └── index.ts                # Vertex AI proxy
├── docs/
│   ├── TELEGRAM_VOICE_AGENT.md         # Telegram docs
│   ├── TWILIO_PHONE_INTEGRATION.md     # Phone docs
│   └── DEPLOYMENT_GUIDE.md             # This file
├── package.json
├── Dockerfile                         # Web app Dockerfile
├── Dockerfile.telegram                # Telegram server Dockerfile
├── Dockerfile.phone                   # Phone server Dockerfile
├── docker-compose.yml                 # Combined Docker Compose
├── .env.example                       # Environment template
├── .env.telegram.example               # Telegram env template
└── .env.phone.example                 # Phone env template
```

---

## 🚀 Deployment Options

### Comparison Table

| Platform | Web App | Telegram | Phone | Cost | Myanmar Support | Ease |
|----------|---------|----------|-------|------|-----------------|------|
| **Coolify** | ✅ | ✅ | ✅ | Free tier | ✅ Excellent | ⭐⭐⭐⭐⭐ |
| **Railway** | ✅ | ✅ | ✅ | Free tier | ✅ Excellent | ⭐⭐⭐⭐⭐ |
| **Render** | ✅ | ✅ | ✅ | Free tier | ✅ Excellent | ⭐⭐⭐⭐ |
| **Vercel** | ✅ | ❌ | ❌ | Free | ✅ Good | ⭐⭐⭐ |
| **Supabase** | ❌ | ✅ | ❌ | Free | ✅ Good | ⭐⭐⭐ |
| **Self-Hosted** | ✅ | ✅ | ✅ | Server cost | ✅ Excellent | ⭐⭐ |

**Recommendation: Coolify or Railway for full deployment**

---

## 📞 Phone Integration (Twilio)

### Myanmar-Specific Configuration

#### Phone Number Options for Myanmar

| Option | Number Type | Cost | Availability | Notes |
|--------|-------------|------|-------------|-------|
| **Twilio (US)** | US number | $1/month | ✅ Available | Works globally, higher Myanmar rates |
| **Twilio (SG)** | Singapore | $2/month | ✅ Available | Better Myanmar rates |
| **Twilio (MY)** | Malaysia | $2/month | ⚠️ Limited | May have better Myanmar rates |
| **Local Provider** | Myanmar | Varies | ❌ Not available | Twilio doesn't support Myanmar numbers |

**Recommendation:** Use **Singapore number** for best Myanmar rates

#### Myanmar Call Rates (Twilio)

| Direction | Rate (USD/min) | Notes |
|-----------|----------------|-------|
| US → Myanmar | $0.15-$0.40 | Varies by carrier |
| Singapore → Myanmar | $0.10-$0.30 | Better rates |
| Myanmar → US | $0.05-$0.15 | Inbound to US number |
| Myanmar → Singapore | $0.03-$0.10 | Inbound to SG number |

**Estimated cost per call: $0.20-$0.50/min**

#### Myanmar Language Support

Configure the AI to respond in **Myanmar (Burmese)**:

```javascript
// In TwilioVoiceAgent.js
const systemInstruction = {
  parts: [{
    text: `You are a helpful AI voice assistant. 
    Speak in Myanmar (Burmese) language by default. 
    Use natural, conversational Myanmar. 
    Keep responses short and clear. 
    If the user speaks English, respond in English. 
    Current date: ${new Date().toLocaleDateString('en-MM')}`
  }]
};
```

#### Myanmar-Specific Phone Features

1. **Myanmar Time Zone Support**
```javascript
// Set timezone for Myanmar (UTC+6:30)
process.env.TZ = 'Asia/Yangon';
```

2. **Myanmar Phone Number Validation**
```javascript
// Validate Myanmar phone numbers
function isMyanmarPhoneNumber(phoneNumber) {
  // Myanmar phone numbers: +95 or 09 followed by 7-9 digits
  const myanmarRegex = /^(\+95|09)[1-9]\d{7,9}$/;
  return myanmarRegex.test(phoneNumber);
}

// Format Myanmar phone number for Twilio
function formatMyanmarNumber(phoneNumber) {
  // Remove leading 0 and add +95
  if (phoneNumber.startsWith('0')) {
    return `+95${phoneNumber.substring(1)}`;
  }
  return phoneNumber;
}
```

3. **Myanmar Carrier Optimization**
```javascript
// Optimize for Myanmar carriers
const MYANMAR_CARRIERS = {
  'MPT': '+959',
  'Telenor': '+959',
  'Ooredoo': '+959',
  'Mytel': '+959'
};

// Route calls through optimal carrier
function getOptimalCarrier(phoneNumber) {
  if (phoneNumber.startsWith('+9592')) return 'MPT';
  if (phoneNumber.startsWith('+9594')) return 'Telenor';
  if (phoneNumber.startsWith('+9597')) return 'Ooredoo';
  if (phoneNumber.startsWith('+9596')) return 'Mytel';
  return 'Default';
}
```

### Twilio Setup for Myanmar

#### Step 1: Get Singapore Number (Recommended)
```bash
# In Twilio Console:
# 1. Go to Phone Numbers → Manage → Buy a Number
# 2. Select Singapore (+65) country
# 3. Choose a number
# 4. Click Buy
```

#### Step 2: Configure for Myanmar
```javascript
// In phoneServer.js
const twilioAgent = createTwilioVoiceAgent({
  accountSid: process.env.TWILIO_ACCOUNT_SID,
  authToken: process.env.TWILIO_AUTH_TOKEN,
  twilioNumber: process.env.TWILIO_PHONE_NUMBER, // +65xxxxxxxx
  vertexProxyUrl: process.env.VITE_VERTEX_LIVE_PROXY_URL,
  vertexProjectId: process.env.VITE_VERTEX_PROJECT_ID,
  vertexLocation: 'asia-southeast1', // Use Singapore region
  model: process.env.VITE_GEMINI_LIVE_MODEL,
  
  // Myanmar-specific settings
  defaultLanguage: 'my', // Myanmar language
  timezone: 'Asia/Yangon',
  
  onStatus: (msg) => console.log(`[Twilio] ${msg}`),
  onTranscript: (txt) => console.log(`[Transcript] ${txt}`),
  onError: (err) => console.error(`[Error] ${err}`)
});
```

#### Step 3: Myanmar Voice Configuration

```javascript
// In TwilioVoiceAgent.js - generateInitialTwiML
generateInitialTwiML(callSid) {
  const twiml = new twilio.twiml.VoiceResponse();
  
  // Myanmar greeting
  twiml.say({
    voice: 'Polly.Amy', // or use a Myanmar voice if available
    language: 'my-MM' // Myanmar language
  }, 'မင်္ဂလာပါ! AI Voice Agent နှင့် ဆက်သွယ်နေပါပြီ။ ပကတိ စကားပြောပါ။');
  
  // Continue with streaming
  twiml.start({
    stream: {
      name: callSid,
      track: 'inbound_track',
      statusCallback: `${this.baseUrl}/twiml/stream`,
      statusCallbackMethod: 'POST',
      statusCallbackEvent: ['start', 'stop', 'media']
    }
  });
  
  return twiml.toString();
}
```

---

## 🤖 Telegram Integration

### Myanmar-Specific Configuration

#### Myanmar Language Support

```javascript
// In TelegramVoiceAgent.js
const DEFAULT_SYSTEM_INSTRUCTION = {
  parts: [{
    text: `You are Portal World's real-time 360 tour voice agent running through 
    Google Cloud Vertex AI Gemini Live. 
    
    IMPORTANT: Speak in Myanmar (Burmese) language by default. 
    Use natural, conversational Myanmar. 
    Keep responses short (1-2 sentences). 
    
    If the user asks in English, respond in English. 
    If the user asks in Myanmar, respond in Myanmar. 
    
    Analyze the current 360 panorama image/frame and this generated location prompt 
    before answering. If the visitor asks follow-up questions, answer from the 
    panorama and prompt context. 
    
    Current location prompt: ${context.locationPrompt || 'Default 360 tour panorama'}. 
    Current panorama URL: ${context.imageUrl || 'embedded default panorama'}.
    
    Today is ${new Date().toLocaleDateString('en-MM', { 
      weekday: 'long', 
      year: 'numeric', 
      month: 'long', 
      day: 'numeric' 
    })} in Myanmar.`
  }]
};
```

#### Myanmar-Specific Commands

```javascript
// In TelegramVoiceAgent.js - handleCommand
async handleCommand(chatId, command) {
  const cmd = command.split(' ')[0].toLowerCase();
  const args = command.split(' ').slice(1);

  switch (cmd) {
    case '/start':
      await this.sendMessage(chatId, 
        '👋 *မင်္ဂလာပါ!* AI Voice Agent သို့ ကြိုဆိုပါတယ်။\n\n' +
        'ဤဘောတ် နှင့် စကားပြောနိုင်ပါပြီ။\n\n' +
        'အသုံးပြုနည်းလမ်းကြောင်းများ:\n' +
        '/start - စတင်ရန်\n' +
        '/help - အကူအညီ\n' +
        '/voice - voice conversation စတင်ရန်\n' +
        '/end - ပိတ်ရန်\n' +
        '/status - အခြေအနေ စစ်ဆေးရန်'
      );
      break;

    case '/help':
      await this.sendMessage(chatId,
        '📋 *AI Voice Agent အကူအညီ*\n\n' +
        'ဤဘောတ် နှင့် voice conversation လုပ်နိုင်ပါတယ်။\n\n' +
        'အသုံးပြုနည်းများ:\n' +
        '1. Voice message ပို့ပါ\n' +
        '2. Text message ပို့ပါ\n' +
        '3. /voice command ဖြင့် voice session စတင်ပါ\n\n' +
        'စွပ်စွဲမှု အဆင်မပြေပါက /help ကို ပြန်ရိုက်ထည့်ပါ'
      );
      break;

    case '/myanmar':
    case '/mm':
      await this.sendMessage(chatId, 
        '🇲🇲 Myanmar language mode activated!\n' +
        'ဤဘောတ် သည် Myanmar language ဖြင့် ပြန်လည်ရပါမည်။'
      );
      break;

    case '/english':
    case '/en':
      await this.sendMessage(chatId, 
        '🇬🇧 English language mode activated!\n' +
        'This bot will now respond in English.'
      );
      break;

    // ... other commands
  }
}
```

#### Myanmar Phone Number Support in Telegram

```javascript
// Add phone number commands
async handleCommand(chatId, command) {
  // ... existing commands

  case '/call':
    if (args.length === 0) {
      await this.sendMessage(chatId, 
        '☎️ Please provide a phone number to call.\n' +
        'Format: /call +959123456789\n' +
        'or /call 09123456789 (Myanmar format)'
      );
      return;
    }
    
    // Format Myanmar number
    let phoneNumber = args[0];
    if (phoneNumber.startsWith('0')) {
      phoneNumber = `+95${phoneNumber.substring(1)}`;
    }
    
    // Validate
    if (!phoneNumber.startsWith('+95')) {
      await this.sendMessage(chatId, 
        '❌ Invalid Myanmar phone number.\n' +
        'Please use format: +959123456789 or 09123456789'
      );
      return;
    }
    
    // Make call via Twilio
    try {
      const result = await fetch('http://localhost:3001/api/call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: phoneNumber })
      });
      
      const data = await result.json();
      if (data.success) {
        await this.sendMessage(chatId, 
          `☎️ Calling ${phoneNumber}...\n` +
          `Call SID: ${data.callSid}`
        );
      } else {
        await this.sendMessage(chatId, 
          '❌ Failed to make call. Please try again.'
        );
      }
    } catch (error) {
      await this.sendMessage(chatId, 
        '❌ Error making call. Please check phone server.'
      );
    }
    break;
}
```

---

## 🌐 Web App Integration

### Myanmar-Specific Configuration

#### Myanmar Language Support

```javascript
// In app.js - Voice Agent configuration
const voiceAgent = createGeminiLiveVoiceAgent({
  vertexProxyUrl: VERTEX_LIVE_PROXY_URL,
  vertexProjectId: VERTEX_PROJECT_ID,
  vertexLocation: VERTEX_LOCATION,
  model: GEMINI_LIVE_MODEL,
  getContext: () => ({...activePanoramaContext, canvas}),
  onStatus: (text) => { status.textContent = text },
  onTranscript: (text) => { voiceTranscript.textContent = text },
  
  // Myanmar-specific settings
  defaultLanguage: 'my',
  systemInstruction: {
    parts: [{
      text: `You are Portal World's real-time 360 tour voice agent. 
      Speak in Myanmar (Burmese) language by default. 
      Use natural, conversational Myanmar. 
      Keep responses short and clear. 
      
      Analyze the current 360 panorama image and location prompt before answering. 
      Current location: ${activePanoramaContext.locationPrompt || '360 tour panorama'}.`
    }]
  }
});
```

#### Myanmar UI Support

```javascript
// Add Myanmar language toggle
const languageToggle = document.createElement('button');
languageToggle.textContent = '🇲🇲 Myanmar';
languageToggle.onclick = () => {
  voiceAgent.defaultLanguage = voiceAgent.defaultLanguage === 'my' ? 'en' : 'my';
  languageToggle.textContent = voiceAgent.defaultLanguage === 'my' ? '🇲🇲 Myanmar' : '🇬🇧 English';
  status.textContent = `Language switched to ${voiceAgent.defaultLanguage === 'my' ? 'Myanmar' : 'English'}`;
};

// Add to UI
hud.appendChild(languageToggle);
```

---

## 🇲🇲 Myanmar-Specific Configuration

### 1. Language Support

#### Vertex AI Language Configuration

```javascript
// In all integrations, set the system instruction to prefer Myanmar
const MYANMAR_SYSTEM_INSTRUCTION = {
  parts: [{
    text: `You are a helpful AI assistant. 
    
    LANGUAGE GUIDELINES:
    - Speak in Myanmar (Burmese) language by default
    - Use natural, conversational Myanmar
    - Keep responses short and clear
    - If user speaks English, respond in English
    - If user speaks Myanmar, respond in Myanmar
    - For mixed conversations, respond in the user's last language
    
    CULTURAL CONTEXT:
    - Use Myanmar cultural references when appropriate
    - Be respectful of Myanmar customs and traditions
    - Use Myanmar time (UTC+6:30) for time references
    - Use Myanmar currency (MMK) when discussing prices
    
    TECHNICAL CONTEXT:
    - You are connected to a 360 panorama viewer
    - Users may ask about locations, landmarks, or general information
    - Provide accurate information about Myanmar when possible`
  }]
};
```

### 2. Time Zone Configuration

```javascript
// Set Myanmar time zone (UTC+6:30)
process.env.TZ = 'Asia/Yangon';

// Format dates for Myanmar
function formatMyanmarDate(date) {
  return date.toLocaleDateString('en-MM', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Yangon'
  });
}

// Example: "Friday, January 1, 2025 at 03:30 PM (Myanmar Time)"
```

### 3. Currency Support

```javascript
// Myanmar currency (MMK) formatting
function formatMMK(amount) {
  return new Intl.NumberFormat('en-MM', {
    style: 'currency',
    currency: 'MMK',
    currencyDisplay: 'narrowSymbol'
  }).format(amount);
}

// Example: formatMMK(1500) → "K1,500"
```

### 4. Phone Number Formatting

```javascript
// Myanmar phone number utilities
const MyanmarPhone = {
  // Validate Myanmar phone number
  isValid: (phoneNumber) => {
    const myanmarRegex = /^(\+95|09)[1-9]\d{7,9}$/;
    return myanmarRegex.test(phoneNumber);
  },
  
  // Format to E.164
  format: (phoneNumber) => {
    if (phoneNumber.startsWith('0')) {
      return `+95${phoneNumber.substring(1)}`;
    }
    return phoneNumber;
  },
  
  // Get carrier from number
  getCarrier: (phoneNumber) => {
    const formatted = phoneNumber.replace(/^\+95/, '').replace(/^0/, '');
    if (formatted.startsWith('2')) return 'MPT';
    if (formatted.startsWith('4')) return 'Telenor';
    if (formatted.startsWith('7')) return 'Ooredoo';
    if (formatted.startsWith('6')) return 'Mytel';
    return 'Unknown';
  },
  
  // Format for display
  display: (phoneNumber) => {
    const formatted = phoneNumber.replace(/^\+95/, '0');
    return formatted.replace(/(\d{3})(\d{3})(\d{3,4})/, '$1 $2 $3');
  }
};

// Usage:
// MyanmarPhone.isValid('09123456789') → true
// MyanmarPhone.format('09123456789') → '+959123456789'
// MyanmarPhone.getCarrier('+95921234567') → 'MPT'
// MyanmarPhone.display('+959123456789') → '09 123 456789'
```

### 5. Myanmar Location Support

```javascript
// Myanmar location data
const MYANMAR_LOCATIONS = {
  'Yangon': {
    name: 'Yangon',
    myanmar: 'ရန်ကုန်',
    latitude: 16.8661,
    longitude: 96.1952,
    timezone: 'Asia/Yangon'
  },
  'Mandalay': {
    name: 'Mandalay',
    myanmar: 'မန္တလေး',
    latitude: 21.9747,
    longitude: 96.0835,
    timezone: 'Asia/Yangon'
  },
  'Naypyidaw': {
    name: 'Naypyidaw',
    myanmar: 'နေပြည်တော်',
    latitude: 19.7633,
    longitude: 96.1287,
    timezone: 'Asia/Yangon'
  },
  'Bagan': {
    name: 'Bagan',
    myanmar: 'ပုဂံ',
    latitude: 21.1722,
    longitude: 94.8492,
    timezone: 'Asia/Yangon'
  },
  'Inle Lake': {
    name: 'Inle Lake',
    myanmar: 'အင်းလေးကန်',
    latitude: 20.5444,
    longitude: 96.9167,
    timezone: 'Asia/Yangon'
  }
};

// Use in 360 panorama context
function getMyanmarLocationPrompt(locationName) {
  const location = MYANMAR_LOCATIONS[locationName];
  if (location) {
    return {
      en: `This is a 360 panorama of ${location.name}, Myanmar. ${location.name} is known for its rich history and culture.`,
      mm: `ဒီတစ်ခုသည် ${location.myanmar}၏ 360 ဒီဂရီ ပနိုရာမာ အပိုင်းတစ်ခုဖြစ်ပါတယ်။ ${location.myanmar} သည် သမိုင်းဝင်နှင့် ယဉ်ကျေးမှု အရင်းအမြစ်များ အတွက် ကျော်ကြားပါတယ်။`
    };
  }
  return {
    en: `This is a 360 panorama of a location in Myanmar.`,
    mm: `ဒီတစ်ခုသည် မြန်မာနိုင်ငံရှိ တစ်နေရာတစ်ခု၏ 360 ဒီဂရီ ပနိုရာမာ အပိုင်းတစ်ခုဖြစ်ပါတယ်။`
  };
}
```

### 6. Myanmar Font Support

```html
<!-- Add Myanmar font to your HTML -->
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Myanmar:wght@400;700&display=swap" rel="stylesheet">

<style>
  body {
    font-family: 'Noto Sans Myanmar', sans-serif;
  }
  
  .myanmar-text {
    font-family: 'Noto Sans Myanmar', 'Pyidaungsu', 'Zawgyi-One', sans-serif;
    font-size: 16px;
    line-height: 1.6;
  }
  
  .english-text {
    font-family: 'Arial', sans-serif;
  }
</style>
```

---

## 🎯 Combined Deployment Scenarios

### Scenario 1: All-in-One Server (Recommended for Small Deployments)

**Architecture:** Single server running all services

```
┌─────────────────────────────────────────────────────────────┐
│                     Combined Server                              │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐          │
│  │  Web App     │  │ Telegram Bot │  │ Phone Server │          │
│  │  (Port 5173) │  │  (Port 3000) │  │  (Port 3001) │          │
│  └─────────────┘  └─────────────┘  └─────────────┘          │
│                                                                  │
│  ┌─────────────────────────────────────────────────────────┐│
│  │              Vertex AI Proxy (Supabase)                     ││
│  │  supabase/functions/vertex-gemini-live                     ││
│  └─────────────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────────────┘
```

#### Docker Compose Configuration

Create `docker-compose.combined.yml`:

```yaml
version: '3.8'

services:
  # Web App (Vite)
  web:
    build:
      context: .
      dockerfile: Dockerfile
    container_name: ai-voice-web
    restart: unless-stopped
    ports:
      - "5173:5173"
    environment:
      - VITE_SUPABASE_URL=${SUPABASE_URL}
      - VITE_SUPABASE_ANON_KEY=${SUPABASE_ANON_KEY}
      - VITE_VERTEX_LIVE_PROXY_URL=${VITE_VERTEX_LIVE_PROXY_URL}
      - VITE_VERTEX_PROJECT_ID=${VITE_VERTEX_PROJECT_ID}
      - VITE_VERTEX_LOCATION=${VITE_VERTEX_LOCATION:-asia-southeast1}
      - VITE_GEMINI_LIVE_MODEL=${VITE_GEMINI_LIVE_MODEL}
    networks:
      - ai-network

  # Telegram Bot Server
  telegram:
    build:
      context: .
      dockerfile: Dockerfile.telegram
    container_name: ai-voice-telegram
    restart: unless-stopped
    ports:
      - "3000:3000"
    environment:
      - TELEGRAM_BOT_TOKEN=${TELEGRAM_BOT_TOKEN}
      - VITE_VERTEX_LIVE_PROXY_URL=${VITE_VERTEX_LIVE_PROXY_URL}
      - VITE_VERTEX_PROJECT_ID=${VITE_VERTEX_PROJECT_ID}
      - VITE_VERTEX_LOCATION=${VITE_VERTEX_LOCATION:-asia-southeast1}
      - VITE_GEMINI_LIVE_MODEL=${VITE_GEMINI_LIVE_MODEL}
      - PORT=3000
      - NODE_ENV=production
    networks:
      - ai-network

  # Phone Server (Twilio)
  phone:
    build:
      context: .
      dockerfile: Dockerfile.phone
    container_name: ai-voice-phone
    restart: unless-stopped
    ports:
      - "3001:3001"
    environment:
      - TWILIO_ACCOUNT_SID=${TWILIO_ACCOUNT_SID}
      - TWILIO_AUTH_TOKEN=${TWILIO_AUTH_TOKEN}
      - TWILIO_PHONE_NUMBER=${TWILIO_PHONE_NUMBER}
      - VITE_VERTEX_LIVE_PROXY_URL=${VITE_VERTEX_LIVE_PROXY_URL}
      - VITE_VERTEX_PROJECT_ID=${VITE_VERTEX_PROJECT_ID}
      - VITE_VERTEX_LOCATION=${VITE_VERTEX_LOCATION:-asia-southeast1}
      - VITE_GEMINI_LIVE_MODEL=${VITE_GEMINI_LIVE_MODEL}
      - PORT=3001
      - NODE_ENV=production
      - BASE_URL=https://your-domain.com
    networks:
      - ai-network

  # Nginx Reverse Proxy (Optional but recommended)
  nginx:
    image: nginx:alpine
    container_name: ai-voice-nginx
    restart: unless-stopped
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./nginx-combined.conf:/etc/nginx/nginx.conf:ro
      - ./ssl:/etc/nginx/ssl:ro
    depends_on:
      - web
      - telegram
      - phone
    networks:
      - ai-network

networks:
  ai-network:
    driver: bridge
```

#### Nginx Configuration

Create `nginx-combined.conf`:

```nginx
worker_processes auto;

events {
    worker_connections 1024;
}

http {
    include mime.types;
    default_type application/octet-stream;
    
    # Logging
    log_format main '$remote_addr - $remote_user [$time_local] "$request" '
                    '$status $body_bytes_sent "$http_referer" '
                    '"$http_user_agent" "$http_x_forwarded_for"';
    
    access_log /var/log/nginx/access.log main;
    error_log /var/log/nginx/error.log warn;
    
    # Performance
    sendfile on;
    tcp_nopush on;
    tcp_nodelay on;
    keepalive_timeout 65;
    
    # Gzip
    gzip on;
    gzip_types text/plain text/css application/json application/javascript;
    
    # Upstream servers
    upstream web {
        server web:5173;
    }
    
    upstream telegram {
        server telegram:3000;
    }
    
    upstream phone {
        server phone:3001;
    }
    
    # HTTPS server
    server {
        listen 443 ssl http2;
        server_name your-domain.com;
        
        # SSL Configuration
        ssl_certificate /etc/nginx/ssl/fullchain.pem;
        ssl_certificate_key /etc/nginx/ssl/privkey.pem;
        ssl_protocols TLSv1.2 TLSv1.3;
        ssl_ciphers HIGH:!aNULL:!MD5;
        
        # Security headers
        add_header X-Frame-Options "SAMEORIGIN" always;
        add_header X-Content-Type-Options "nosniff" always;
        add_header X-XSS-Protection "1; mode=block" always;
        
        # Web App
        location / {
            proxy_pass http://web;
            proxy_http_version 1.1;
            proxy_set_header Upgrade $http_upgrade;
            proxy_set_header Connection "upgrade";
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto $scheme;
        }
        
        # Telegram Webhook
        location /webhook {
            proxy_pass http://telegram/webhook;
            proxy_http_version 1.1;
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto $scheme;
        }
        
        # Telegram API
        location /api/telegram {
            proxy_pass http://telegram/api/telegram;
            proxy_http_version 1.1;
            proxy_set_header Host $host;
        }
        
        # Twilio TwiML
        location /twiml {
            proxy_pass http://phone/twiml;
            proxy_http_version 1.1;
            proxy_set_header Host $host;
        }
        
        # Twilio API
        location /api/call {
            proxy_pass http://phone/api/call;
            proxy_http_version 1.1;
            proxy_set_header Host $host;
        }
        
        # Health checks
        location /health {
            proxy_pass http://telegram/health;
            proxy_http_version 1.1;
        }
        
        location /phone/health {
            proxy_pass http://phone/health;
            proxy_http_version 1.1;
        }
    }
    
    # HTTP to HTTPS redirect
    server {
        listen 80;
        server_name your-domain.com;
        return 301 https://$host$request_uri;
    }
}
```

#### Deployment Steps

1. **Create `.env` file:**
```bash
cp .env.example .env
# Edit with your values
```

2. **Set up SSL certificates:**
```bash
mkdir -p ssl
# Place your certificates in ssl/
# Or use Let's Encrypt with certbot
```

3. **Start services:**
```bash
docker-compose -f docker-compose.combined.yml up -d --build
```

4. **Configure webhooks:**
```bash
# Telegram
curl -X POST http://localhost:3000/set-webhook \
  -H "Content-Type: application/json" \
  -d '{"url": "https://your-domain.com/webhook"}'

# Twilio
# In Twilio Console:
# Phone Numbers → Your Number →
# A CALL COMES IN: https://your-domain.com/twiml/voice
# CALL STATUS CHANGES: https://your-domain.com/twiml/status
```

5. **Access services:**
- Web App: `https://your-domain.com`
- Telegram Bot: Search for your bot in Telegram
- Phone: Call your Twilio number

---

### Scenario 2: Separate Servers (Recommended for Production)

**Architecture:** Separate servers for each service

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Web Server     │    │  Telegram Server │    │   Phone Server   │
│   (Coolify)      │    │   (Coolify)      │    │   (Coolify)      │
└────────┬────────┘    └────────┬────────┘    └────────┬────────┘
         │                     │                     │
         ▼                     ▼                     ▼
┌─────────────────────────────────────────────────────────────┐
│                    Vertex AI Proxy (Supabase)                     │
└─────────────────────────────────────────────────────────────┘
```

#### Coolify Configuration

1. **Create three separate projects in Coolify:**
   - `ai-voice-web` (for web app)
   - `ai-voice-telegram` (for Telegram bot)
   - `ai-voice-phone` (for phone system)

2. **Configure each project:**

**Web App Project:**
- Build command: `npm install && npm run build`
- Start command: `npm run preview`
- Port: 5173
- Environment variables:
  ```
  VITE_SUPABASE_URL=https://your-project.supabase.co
  VITE_SUPABASE_ANON_KEY=your-anon-key
  VITE_VERTEX_LIVE_PROXY_URL=https://your-project.supabase.co/functions/v1/vertex-gemini-live
  VITE_VERTEX_PROJECT_ID=your-google-cloud-project-id
  VITE_VERTEX_LOCATION=asia-southeast1
  VITE_GEMINI_LIVE_MODEL=gemini-live-2.5-flash-native-audio
  ```

**Telegram Bot Project:**
- Build command: `npm install`
- Start command: `npm run start:telegram`
- Port: 3000
- Environment variables:
  ```
  TELEGRAM_BOT_TOKEN=your-telegram-token
  VITE_VERTEX_LIVE_PROXY_URL=https://your-project.supabase.co/functions/v1/vertex-gemini-live
  VITE_VERTEX_PROJECT_ID=your-google-cloud-project-id
  VITE_VERTEX_LOCATION=asia-southeast1
  VITE_GEMINI_LIVE_MODEL=gemini-live-2.5-flash-native-audio
  PORT=3000
  BASE_URL=https://telegram.your-domain.com
  ```

**Phone Server Project:**
- Build command: `npm install`
- Start command: `npm run start:phone`
- Port: 3001
- Environment variables:
  ```
  TWILIO_ACCOUNT_SID=your-twilio-sid
  TWILIO_AUTH_TOKEN=your-twilio-token
  TWILIO_PHONE_NUMBER=+65xxxxxxxx  # Singapore number recommended
  VITE_VERTEX_LIVE_PROXY_URL=https://your-project.supabase.co/functions/v1/vertex-gemini-live
  VITE_VERTEX_PROJECT_ID=your-google-cloud-project-id
  VITE_VERTEX_LOCATION=asia-southeast1
  VITE_GEMINI_LIVE_MODEL=gemini-live-2.5-flash-native-audio
  PORT=3001
  BASE_URL=https://phone.your-domain.com
  ```

3. **Set up DNS:**
   - `your-domain.com` → Web App
   - `telegram.your-domain.com` → Telegram Bot
   - `phone.your-domain.com` → Phone Server

4. **Configure webhooks:**
   - Telegram: `https://telegram.your-domain.com/webhook`
   - Twilio: `https://phone.your-domain.com/twiml/voice`

---

### Scenario 3: Serverless Deployment

**Architecture:** Serverless functions for API, static hosting for web

```
┌─────────────────┐    ┌─────────────────┐
│   Static Host    │    │  Serverless      │
│   (Vercel)       │    │  (Vercel/Supabase)│
│                 │    │                 │
│ - Web App       │    │ - Telegram Bot  │
│ - Static files  │    │ - Phone API     │
└─────────────────┘    └─────────────────┘
         │                     │
         ▼                     ▼
┌─────────────────────────────────────────────────────────────┐
│                    Vertex AI Proxy (Supabase)                     │
└─────────────────────────────────────────────────────────────┘
```

#### Limitations

| Service | Serverless Support | Notes |
|---------|-------------------|-------|
| Web App | ✅ Yes | Static hosting |
| Telegram Bot | ⚠️ Partial | Webhook works, but WebSocket issues |
| Phone System | ❌ No | Requires persistent connections |

**Recommendation:** Use serverless only for web app, use Coolify/Railway for Telegram and Phone.

---

## 📊 Monitoring and Maintenance

### Health Checks

All servers provide health check endpoints:

```bash
# Web App
curl https://your-domain.com/health

# Telegram Bot
curl https://telegram.your-domain.com/health

# Phone Server
curl https://phone.your-domain.com/health
```

### Logging

#### Centralized Logging with ELK Stack

```yaml
# docker-compose.logging.yml
version: '3.8'

services:
  elasticsearch:
    image: docker.elastic.co/elasticsearch/elasticsearch:8.12.0
    environment:
      - discovery.type=single-node
      - xpack.security.enabled=false
    ports:
      - "9200:9200"
    volumes:
      - elasticsearch-data:/usr/share/elasticsearch/data

  logstash:
    image: docker.elastic.co/logstash/logstash:8.12.0
    volumes:
      - ./logstash.conf:/usr/share/logstash/pipeline/logstash.conf
    depends_on:
      - elasticsearch

  kibana:
    image: docker.elastic.co/kibana/kibana:8.12.0
    ports:
      - "5601:5601"
    depends_on:
      - elasticsearch

volumes:
  elasticsearch-data:
```

#### Logstash Configuration

Create `logstash.conf`:

```conf
input {
  file {
    path => ["/var/log/nginx/access.log", "/var/log/nginx/error.log"]
    start_position => "beginning"
    sincedb_path => "/dev/null"
    tags => ["nginx"]
  }
  
  file {
    path => ["/var/log/telegram/*.log"]
    start_position => "beginning"
    tags => ["telegram"]
  }
  
  file {
    path => ["/var/log/phone/*.log"]
    start_position => "beginning"
    tags => ["phone"]
  }
}

filter {
  if [tags] == "nginx" {
    grok {
      match => { "message" => "%{COMBINEDAPACHELOG}" }
    }
    date {
      match => [ "timestamp", "dd/MMM/yyyy:HH:mm:ss Z" ]
    }
  }
  
  if [tags] == "telegram" or [tags] == "phone" {
    json {
      source => "message"
    }
  }
}

output {
  elasticsearch {
    hosts => ["elasticsearch:9200"]
    index => "ai-voice-agent-%{+YYYY.MM.dd}"
  }
}
```

### Metrics with Prometheus + Grafana

```yaml
# docker-compose.monitoring.yml
version: '3.8'

services:
  prometheus:
    image: prom/prometheus:latest
    ports:
      - "9090:9090"
    volumes:
      - ./prometheus.yml:/etc/prometheus/prometheus.yml
      - prometheus-data:/prometheus

  grafana:
    image: grafana/grafana:latest
    ports:
      - "3000:3000"
    volumes:
      - grafana-data:/var/lib/grafana
    depends_on:
      - prometheus

volumes:
  prometheus-data:
  grafana-data:
```

#### Prometheus Configuration

Create `prometheus.yml`:

```yaml
global:
  scrape_interval: 15s
  evaluation_interval: 15s

scrape_configs:
  - job_name: 'web'
    static_configs:
      - targets: ['web:5173']
    metrics_path: '/metrics'

  - job_name: 'telegram'
    static_configs:
      - targets: ['telegram:3000']
    metrics_path: '/metrics'

  - job_name: 'phone'
    static_configs:
      - targets: ['phone:3001']
    metrics_path: '/metrics'

  - job_name: 'node'
    static_configs:
      - targets: ['web:5173', 'telegram:3000', 'phone:3001']
```

### Alerting

#### Example Alert Rules

```yaml
# prometheus-alerts.yml
groups:
- name: ai-voice-alerts
  rules:
  - alert: HighErrorRate
    expr: rate(http_requests_total{status=~"5.."}[1m]) / rate(http_requests_total[1m]) > 0.1
    for: 5m
    labels:
      severity: critical
    annotations:
      summary: "High error rate on {{ $labels.instance }}"
      description: "Error rate is {{ $value }} for the last 5 minutes"

  - alert: HighLatency
    expr: histogram_quantile(0.95, sum(rate(http_request_duration_seconds_bucket[5m])) by (le)) > 2
    for: 5m
    labels:
      severity: warning
    annotations:
      summary: "High latency on {{ $labels.instance }}"
      description: "95th percentile latency is {{ $value }} seconds"

  - alert: ServerDown
    expr: up == 0
    for: 1m
    labels:
      severity: critical
    annotations:
      summary: "Server {{ $labels.instance }} is down"
      description: "{{ $labels.instance }} has been down for more than 1 minute"

  - alert: HighMemoryUsage
    expr: (node_memory_MemTotal_bytes - node_memory_MemAvailable_bytes) / node_memory_MemTotal_bytes * 100 > 80
    for: 5m
    labels:
      severity: warning
    annotations:
      summary: "High memory usage on {{ $labels.instance }}"
      description: "Memory usage is {{ $value }}%"

  - alert: HighCPUUsage
    expr: 100 - (avg by(instance) (rate(node_cpu_seconds_total{mode="idle"}[1m])) * 100) > 80
    for: 5m
    labels:
      severity: warning
    annotations:
      summary: "High CPU usage on {{ $labels.instance }}"
      description: "CPU usage is {{ $value }}%"
```

---

## 🔧 Troubleshooting

### Common Issues and Solutions

#### Web App Issues

| Issue | Cause | Solution |
|-------|-------|----------|
| Blank page | Vite not building | Run `npm run build` |
| WebSocket error | Proxy not configured | Check Nginx WebSocket config |
| 360 not loading | Texture error | Check CORS headers |
| Voice not working | Mic permission | Check browser permissions |

#### Telegram Bot Issues

| Issue | Cause | Solution |
|-------|-------|----------|
| Bot not responding | Webhook not set | Set webhook with `/set-webhook` |
| 403 Forbidden | JWT verification | Deploy with `--no-verify-jwt` |
| WebSocket failed | Proxy down | Check Supabase function logs |
| Voice not playing | Audio format | Check audio conversion |

#### Phone System Issues

| Issue | Cause | Solution |
|-------|-------|----------|
| Call fails | Invalid number | Verify Twilio number |
| No audio | WebSocket error | Check Vertex AI proxy |
| High latency | Region mismatch | Use `asia-southeast1` |
| Call drops | Trial account | Upgrade to paid account |

#### Myanmar-Specific Issues

| Issue | Cause | Solution |
|-------|-------|----------|
| Myanmar text not displaying | Font missing | Add Myanmar font |
| Wrong timezone | Not configured | Set `TZ=Asia/Yangon` |
| Phone number validation fails | Format issue | Use MyanmarPhone utilities |
| High call costs | Wrong region | Use Singapore number |

### Debugging Commands

#### Check Server Logs

```bash
# Docker
docker logs ai-voice-web
docker logs ai-voice-telegram
docker logs ai-voice-phone

# Coolify
coolify logs ai-voice-web
coolify logs ai-voice-telegram
coolify logs ai-voice-phone
```

#### Test Connections

```bash
# Test Vertex AI proxy
curl https://your-project.supabase.co/functions/v1/vertex-gemini-live

# Test Telegram webhook
curl -X POST http://localhost:3000/webhook \
  -H "Content-Type: application/json" \
  -d '{"update_id":1,"message":{"chat":{"id":123},"text":"/start"}}'

# Test Twilio webhook
curl http://localhost:3001/twiml/voice?callSid=test123

# Test phone API
curl -X POST http://localhost:3001/api/call \
  -H "Content-Type: application/json" \
  -d '{"to": "+15005550006"}'
```

#### Check Network Connectivity

```bash
# Test connection to Supabase
curl -v https://your-project.supabase.co/functions/v1/vertex-gemini-live

# Test WebSocket connection
wscat -c wss://your-project.supabase.co/functions/v1/vertex-gemini-live?project=your-project

# Test Twilio API
curl -u "ACxxxxxxxx:your-auth-token" \
  "https://api.twilio.com/2010-04-01/Accounts/ACxxxxxxxx/Calls.json"
```

### Myanmar-Specific Debugging

#### Test Myanmar Phone Number Validation

```javascript
// Test Myanmar phone number utilities
console.log(MyanmarPhone.isValid('09123456789')); // true
console.log(MyanmarPhone.isValid('+959123456789')); // true
console.log(MyanmarPhone.isValid('09123')); // false
console.log(MyanmarPhone.format('09123456789')); // +959123456789
console.log(MyanmarPhone.getCarrier('+95921234567')); // MPT
```

#### Test Myanmar Date Formatting

```javascript
console.log(formatMyanmarDate(new Date()));
// "Friday, January 1, 2025 at 03:30 PM (Myanmar Time)"
```

#### Test Myanmar Currency Formatting

```javascript
console.log(formatMMK(1500)); // "K1,500"
console.log(formatMMK(1500000)); // "K1,500,000"
```

---

## 💰 Cost Optimization for Myanmar

### Cost Breakdown

#### Twilio Costs (Myanmar)

| Service | Rate (USD) | Myanmar Notes |
|---------|-------------|---------------|
| Singapore Number | $2/month | Best for Myanmar |
| US Number | $1/month | Higher Myanmar rates |
| Inbound (MY → SG) | $0.03-$0.10/min | Best rate |
| Outbound (SG → MY) | $0.10-$0.30/min | Reasonable |
| SMS (MY) | $0.05-$0.10/message | Varies by carrier |

#### Vertex AI Costs

| Model | Input (USD/min) | Output (USD/min) | Total |
|-------|-----------------|------------------|-------|
| gemini-live-2.5-flash-native-audio | $0.0025 | $0.0075 | $0.01 |

#### Supabase Costs

| Service | Free Tier | Paid Tier | Notes |
|---------|-----------|-----------|-------|
| Edge Functions | 100,000 invocations/month | $0.50 per 100K | More than enough |
| Bandwidth | 100GB/month | $0.09/GB | For audio streaming |

### Total Estimated Costs

| Scenario | Calls/Month | Duration | Cost/Month (USD) |
|----------|------------|----------|------------------|
| Small | 100 | 5 min | $15-$25 |
| Medium | 500 | 5 min | $75-$125 |
| Large | 2,000 | 5 min | $300-$500 |

### Cost Optimization Tips

#### 1. Use Singapore Number
```bash
# In Twilio Console, buy a Singapore number (+65)
# Better rates for Myanmar calls
```

#### 2. Set Call Duration Limits
```javascript
// In phoneServer.js
const MAX_CALL_DURATION = 10 * 60 * 1000; // 10 minutes

// Check and end long calls
setInterval(() => {
  const calls = twilioAgent.getActiveCalls();
  calls.forEach(async (call) => {
    if (call.duration > MAX_CALL_DURATION) {
      await twilioAgent.endCall(call.sid);
      console.log(`Call ${call.sid} ended due to duration limit`);
    }
  });
}, 60000); // Check every minute
```

#### 3. Use Call Queuing
```javascript
// Limit concurrent calls
const MAX_CONCURRENT_CALLS = 10;
let activeCallCount = 0;

async function makeCall(to) {
  if (activeCallCount >= MAX_CONCURRENT_CALLS) {
    throw new Error('Maximum concurrent calls reached. Please try again later.');
  }
  
  activeCallCount++;
  
  try {
    const call = await twilioAgent.makeCall(to);
    return call;
  } finally {
    activeCallCount--;
  }
}
```

#### 4. Optimize Audio Quality
```javascript
// Use lower sample rate for cost savings
const AUDIO_CONFIG = {
  sampleRate: 8000, // 8kHz instead of 16kHz
  bitsPerSample: 16,
  channels: 1,
  mimeType: 'audio/pcm;rate=8000'
};

// Note: Vertex AI requires 16kHz, so you'll need to upsample
// But this reduces Twilio streaming costs
```

#### 5. Use Caching for Common Responses
```javascript
// Cache frequent AI responses
const responseCache = new Map();

async function getAIResponse(prompt) {
  const cacheKey = prompt.toLowerCase();
  
  if (responseCache.has(cacheKey)) {
    return responseCache.get(cacheKey);
  }
  
  const response = await callVertexAI(prompt);
  responseCache.set(cacheKey, response);
  
  // Clear cache periodically
  setTimeout(() => responseCache.delete(cacheKey), 3600000); // 1 hour
  
  return response;
}
```

#### 6. Use Myanmar-Specific Rate Limits
```javascript
// Rate limit for Myanmar numbers
const MYANMAR_RATE_LIMIT = {
  maxCallsPerDay: 100, // For trial accounts
  maxDurationPerCall: 15 * 60 * 1000, // 15 minutes
  maxConcurrentCalls: 5
};

// Track usage
const myanmarUsage = {
  callsToday: 0,
  activeCalls: 0
};

async function makeMyanmarCall(to) {
  // Check rate limits
  if (myanmarUsage.callsToday >= MYANMAR_RATE_LIMIT.maxCallsPerDay) {
    throw new Error('Daily call limit reached for Myanmar numbers');
  }
  
  if (myanmarUsage.activeCalls >= MYANMAR_RATE_LIMIT.maxConcurrentCalls) {
    throw new Error('Maximum concurrent calls reached for Myanmar');
  }
  
  myanmarUsage.callsToday++;
  myanmarUsage.activeCalls++;
  
  try {
    const call = await twilioAgent.makeCall(to);
    
    // Track call end
    call.on('end', () => {
      myanmarUsage.activeCalls--;
    });
    
    return call;
  } catch (error) {
    myanmarUsage.activeCalls--;
    throw error;
  }
}

// Reset daily counter at midnight Myanmar time
setInterval(() => {
  const now = new Date();
  const myanmarTime = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Yangon' }));
  
  if (myanmarTime.getHours() === 0 && myanmarTime.getMinutes() === 0) {
    myanmarUsage.callsToday = 0;
  }
}, 60000); // Check every minute
```

---

## 🎯 Summary Checklist

### Before Deployment

- [ ] **Google Cloud** account with Vertex AI enabled
- [ ] **Supabase** project with Edge Functions
- [ ] **Twilio** account with phone number
- [ ] **Telegram** bot token
- [ ] **Domain name** with SSL certificates
- [ ] **Environment variables** configured
- [ ] **Docker** installed (for local testing)
- [ ] **Node.js** 18+ installed

### Deployment Steps

1. **Deploy Vertex AI Proxy**
   ```bash
   cd supabase/functions/vertex-gemini-live
   supabase functions deploy vertex-gemini-live --no-verify-jwt
   ```

2. **Deploy Web App**
   ```bash
   # On Coolify/Railway/Render
   npm run build
   npm run preview
   ```

3. **Deploy Telegram Bot**
   ```bash
   # On Coolify/Railway/Render
   npm run start:telegram
   ```

4. **Deploy Phone Server**
   ```bash
   # On Coolify/Railway/Render
   npm run start:phone
   ```

5. **Configure Webhooks**
   - Telegram: Set webhook URL
   - Twilio: Configure call webhooks

6. **Test All Integrations**
   - Web: Open browser and test voice
   - Telegram: Send /start command
   - Phone: Make a test call

### Post-Deployment

- [ ] **Monitor** server health
- [ ] **Set up** logging and metrics
- [ ] **Configure** alerts
- [ ] **Test** Myanmar-specific features
- [ ] **Optimize** costs
- [ ] **Document** deployment

---

## 📚 Additional Resources

### Twilio Resources
- [Twilio Documentation](https://www.twilio.com/docs)
- [Twilio Voice API](https://www.twilio.com/docs/voice)
- [Twilio Pricing](https://www.twilio.com/voice/pricing)
- [Twilio Myanmar Coverage](https://www.twilio.com/help/faq/voice/which-countries-does-twilio-support-for-voice)

### Telegram Resources
- [Telegram Bot API](https://core.telegram.org/bots/api)
- [Telegram Bot FAQ](https://core.telegram.org/bots/faq)

### Vertex AI Resources
- [Vertex AI Documentation](https://cloud.google.com/vertex-ai/docs)
- [Gemini Live Documentation](https://cloud.google.com/vertex-ai/generative-ai/docs/live)

### Myanmar Resources
- [Myanmar Time Zone](https://www.timeanddate.com/time/zone/asia/yangon)
- [Myanmar Phone Number Format](https://www.countrycode.org/myanmar)
- [Myanmar Language](https://en.wikipedia.org/wiki/Burmese_language)

---

## 🤝 Support

If you encounter issues:

1. **Check this documentation**
2. **Review the troubleshooting section**
3. **Check server logs**
4. **Verify environment variables**
5. **Test individual components**
6. **Create an issue in the repository**

---

## 🎉 Conclusion

You now have a **complete AI Voice Agent system** with:

✅ **Web App** - Interactive 360 panorama viewer with voice
✅ **Telegram Bot** - Voice messages via Telegram
✅ **Phone System** - Direct phone calls to AI
✅ **Myanmar Support** - Language, local numbers, optimization

**All three integrations share the same powerful Vertex AI backend!**

Your users can now interact with your AI Voice Agent through:
- 🌐 **Web browsers** (360 tours + voice)
- 🤖 **Telegram** (voice messages)
- 📞 **Phone calls** (any phone number)

**Happy deploying!** 🚀

---

*Last updated: January 2025*
*Version: 1.0.0*
