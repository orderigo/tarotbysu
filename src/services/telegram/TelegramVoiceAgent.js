/**
 * Telegram AI Voice Agent
 * Integrates with Vertex AI Gemini Live via Supabase Edge Function
 * Provides voice conversation capabilities through Telegram bot
 */

const DEFAULT_MODEL = 'gemini-live-2.5-flash-native-audio';
const DEFAULT_LOCATION = 'us-central1';

/**
 * Telegram Voice Agent Configuration
 * @typedef {Object} TelegramVoiceAgentConfig
 * @property {string} botToken - Telegram Bot Token from @BotFather
 * @property {string} vertexProxyUrl - Supabase Edge Function URL for Vertex AI
 * @property {string} [vertexProjectId] - Google Cloud Project ID
 * @property {string} [vertexLocation] - Google Cloud Location (default: us-central1)
 * @property {string} [model] - Gemini Live model (default: gemini-live-2.5-flash-native-audio)
 * @property {Function} [onStatus] - Status update callback
 * @property {Function} [onTranscript] - Transcript callback
 * @property {Function} [onError] - Error callback
 */

/**
 * Conversation State
 * @typedef {Object} ConversationState
 * @property {number} chatId - Telegram chat ID
 * @property {WebSocket} [websocket] - Active WebSocket connection
 * @property {string} [sessionId] - Unique session identifier
 * @property {Date} [lastActivity] - Last activity timestamp
 * @property {Array} [history] - Conversation history
 */

class TelegramVoiceAgent {
  constructor(config = {}) {
    this.botToken = config.botToken;
    this.vertexProxyUrl = config.vertexProxyUrl;
    this.vertexProjectId = config.vertexProjectId || '';
    this.vertexLocation = config.vertexLocation || DEFAULT_LOCATION;
    this.model = config.model || DEFAULT_MODEL;
    this.onStatus = config.onStatus || (() => {});
    this.onTranscript = config.onTranscript || (() => {});
    this.onError = config.onError || (() => {});
    
    // Active conversations
    this.conversations = new Map();
    
    // Telegram API base URL
    this.telegramApiUrl = `https://api.telegram.org/bot${this.botToken}`;
    
    // Audio configuration
    this.audioConfig = {
      sampleRate: 16000,
      bitsPerSample: 16,
      channels: 1,
      mimeType: 'audio/pcm;rate=16000'
    };
  }

  /**
   * Initialize the Telegram bot
   */
  async init() {
    if (!this.botToken) {
      throw new Error('Telegram Bot Token is required. Get it from @BotFather');
    }
    if (!this.vertexProxyUrl) {
      throw new Error('Vertex AI Proxy URL is required for voice capabilities');
    }
    
    this.onStatus('Telegram Voice Agent initialized');
    return this;
  }

  /**
   * Get bot information
   */
  async getMe() {
    const response = await fetch(`${this.telegramApiUrl}/getMe`);
    return response.json();
  }

  /**
   * Set webhook for receiving updates
   * @param {string} url - Webhook URL
   */
  async setWebhook(url) {
    const response = await fetch(`${this.telegramApiUrl}/setWebhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url })
    });
    return response.json();
  }

  /**
   * Delete webhook
   */
  async deleteWebhook() {
    const response = await fetch(`${this.telegramApiUrl}/deleteWebhook`);
    return response.json();
  }

  /**
   * Get updates (polling method)
   * @param {number} [offset] - Offset for polling
   * @param {number} [limit] - Limit of updates
   * @param {number} [timeout] - Timeout in seconds
   */
  async getUpdates(offset, limit = 100, timeout = 0) {
    const params = new URLSearchParams();
    if (offset) params.append('offset', offset);
    if (limit) params.append('limit', limit);
    if (timeout) params.append('timeout', timeout);
    
    const response = await fetch(`${this.telegramApiUrl}/getUpdates?${params}`);
    return response.json();
  }

  /**
   * Send text message
   * @param {number} chatId - Chat ID
   * @param {string} text - Message text
   * @param {Object} [options] - Additional options
   */
  async sendMessage(chatId, text, options = {}) {
    const response = await fetch(`${this.telegramApiUrl}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: text,
        parse_mode: 'Markdown',
        ...options
      })
    });
    return response.json();
  }

  /**
   * Send voice message (OGA format)
   * @param {number} chatId - Chat ID
   * @param {Blob|Buffer} audioBlob - Audio data
   * @param {Object} [options] - Additional options
   */
  async sendVoice(chatId, audioBlob, options = {}) {
    const formData = new FormData();
    formData.append('chat_id', chatId);
    formData.append('voice', audioBlob, 'voice.ogg');
    
    if (options.caption) formData.append('caption', options.caption);
    if (options.duration) formData.append('duration', options.duration);
    
    const response = await fetch(`${this.telegramApiUrl}/sendVoice`, {
      method: 'POST',
      body: formData
    });
    return response.json();
  }

  /**
   * Send audio message
   * @param {number} chatId - Chat ID
   * @param {Blob|Buffer} audioBlob - Audio data
   * @param {Object} [options] - Additional options
   */
  async sendAudio(chatId, audioBlob, options = {}) {
    const formData = new FormData();
    formData.append('chat_id', chatId);
    formData.append('audio', audioBlob, 'audio.mp3');
    
    if (options.caption) formData.append('caption', options.caption);
    if (options.duration) formData.append('duration', options.duration);
    
    const response = await fetch(`${this.telegramApiUrl}/sendAudio`, {
      method: 'POST',
      body: formData
    });
    return response.json();
  }

  /**
   * Send typing action
   * @param {number} chatId - Chat ID
   */
  async sendChatAction(chatId, action = 'typing') {
    const response = await fetch(`${this.telegramApiUrl}/sendChatAction`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        action: action
      })
    });
    return response.json();
  }

  /**
   * Normalize WebSocket URL for Vertex AI proxy
   * @param {Object} params - Query parameters
   * @returns {string} Normalized WebSocket URL
   */
  normalizeWebSocketUrl(params = {}) {
    if (!this.vertexProxyUrl) return '';
    
    const url = new URL(this.vertexProxyUrl, 'https://example.com');
    const projectFunctionsHostMatch = url.hostname.match(/^([^.]+)\.functions\.supabase\.co$/);
    
    if (projectFunctionsHostMatch) {
      url.hostname = `${projectFunctionsHostMatch[1]}.supabase.co`;
      if (!url.pathname.startsWith('/functions/v1/')) {
        url.pathname = `/functions/v1${url.pathname.startsWith('/') ? url.pathname : `/${url.pathname}`}`;
      }
    }
    
    if (url.protocol === 'http:') url.protocol = 'ws:';
    if (url.protocol === 'https:') url.protocol = 'wss:';
    
    // Add query parameters
    Object.entries({
      project: this.vertexProjectId,
      location: this.vertexLocation,
      model: this.model,
      ...params
    }).forEach(([key, value]) => {
      if (value) url.searchParams.set(key, value);
    });
    
    return url.toString();
  }

  /**
   * Base64 to Uint8Array
   * @param {string} base64 - Base64 encoded string
   * @returns {Uint8Array} Decoded bytes
   */
  base64ToUint8Array(base64) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  /**
   * ArrayBuffer to Base64
   * @param {ArrayBuffer} buffer - Array buffer
   * @returns {string} Base64 encoded string
   */
  arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return btoa(binary);
  }

  /**
   * Float32 to 16-bit PCM
   * @param {Float32Array} float32Array - Float32 samples
   * @returns {ArrayBuffer} 16-bit PCM buffer
   */
  floatTo16BitPcm(float32Array) {
    const buffer = new ArrayBuffer(float32Array.length * 2);
    const view = new DataView(buffer);
    float32Array.forEach((sample, index) => {
      const clamped = Math.max(-1, Math.min(1, sample));
      view.setInt16(index * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    });
    return buffer;
  }

  /**
   * Start a voice conversation session
   * @param {number} chatId - Telegram chat ID
   * @returns {Promise<Object>} Session information
   */
  async startVoiceSession(chatId) {
    if (this.conversations.has(chatId)) {
      await this.endVoiceSession(chatId);
    }

    const sessionId = `telegram-${chatId}-${Date.now()}`;
    const websocketUrl = this.normalizeWebSocketUrl({ sessionId });
    
    try {
      await this.sendMessage(chatId, '🎤 *Voice conversation started!*\n\nSpeak naturally, I\'m listening...');
      await this.sendChatAction(chatId, 'record_voice');
      
      const state = {
        chatId,
        sessionId,
        lastActivity: new Date(),
        history: [],
        isListening: true
      };
      
      this.conversations.set(chatId, state);
      this.onStatus(`Voice session started for chat ${chatId}`);
      
      return { success: true, sessionId, chatId };
    } catch (error) {
      this.onError(`Failed to start voice session: ${error.message}`);
      await this.sendMessage(chatId, '❌ Failed to start voice conversation. Please try again.');
      return { success: false, error: error.message };
    }
  }

  /**
   * End a voice conversation session
   * @param {number} chatId - Telegram chat ID
   */
  async endVoiceSession(chatId) {
    const state = this.conversations.get(chatId);
    if (!state) return;

    if (state.websocket) {
      try {
        state.websocket.close();
      } catch (error) {
        console.warn('Error closing WebSocket:', error);
      }
    }

    this.conversations.delete(chatId);
    this.onStatus(`Voice session ended for chat ${chatId}`);
  }

  /**
   * Process text message (non-voice)
   * @param {number} chatId - Chat ID
   * @param {string} text - User text
   */
  async processTextMessage(chatId, text) {
    await this.sendChatAction(chatId, 'typing');
    
    // For now, send a simple response
    // In a full implementation, this would connect to Vertex AI
    const response = `You said: "${text}"`;
    
    await this.sendMessage(chatId, response);
    this.onTranscript(`User: ${text}\nBot: ${response}`);
  }

  /**
   * Process voice message from Telegram
   * @param {number} chatId - Chat ID
   * @param {Object} voiceMessage - Telegram voice message object
   */
  async processVoiceMessage(chatId, voiceMessage) {
    await this.sendChatAction(chatId, 'record_voice');
    
    try {
      // Get the voice file
      const fileId = voiceMessage.voice.file_id;
      const fileResponse = await fetch(`${this.telegramApiUrl}/getFile?file_id=${fileId}`);
      const fileData = await fileResponse.json();
      
      if (!fileData.result?.file_path) {
        throw new Error('Failed to get file path');
      }
      
      // Download the voice file
      const fileUrl = `https://api.telegram.org/file/bot${this.botToken}/${fileData.result.file_path}`;
      const audioResponse = await fetch(fileUrl);
      const audioBlob = await audioResponse.blob();
      
      // Convert OGG to PCM (simplified - in production use a proper converter)
      // For now, we'll acknowledge receipt
      await this.sendMessage(chatId, '🎧 Voice received! Processing...');
      
      this.onTranscript(`User: [Voice message received]`);
      
      // In a full implementation, this would:
      // 1. Convert OGG to PCM 16kHz
      // 2. Send to Vertex AI via WebSocket
      // 3. Receive and send back the AI response
      
    } catch (error) {
      this.onError(`Voice processing error: ${error.message}`);
      await this.sendMessage(chatId, '❌ Error processing voice message. Please try again.');
    }
  }

  /**
   * Process Telegram update
   * @param {Object} update - Telegram update object
   */
  async processUpdate(update) {
    const message = update.message || update.edited_message;
    if (!message) return;

    const chatId = message.chat.id;
    const text = message.text;
    const voice = message.voice;
    const audio = message.audio;

    // Handle commands
    if (text && text.startsWith('/')) {
      await this.handleCommand(chatId, text);
      return;
    }

    // Handle voice messages
    if (voice) {
      await this.processVoiceMessage(chatId, voice);
      return;
    }

    // Handle audio messages
    if (audio) {
      await this.processVoiceMessage(chatId, { voice: audio });
      return;
    }

    // Handle text messages
    if (text) {
      await this.processTextMessage(chatId, text);
      return;
    }
  }

  /**
   * Handle Telegram commands
   * @param {number} chatId - Chat ID
   * @param {string} command - Command text
   */
  async handleCommand(chatId, command) {
    const cmd = command.split(' ')[0].toLowerCase();
    const args = command.split(' ').slice(1);

    switch (cmd) {
      case '/start':
        await this.sendMessage(chatId, 
          '👋 *Welcome to AI Voice Agent!*\n\n' +
          'I can have voice conversations with you.\n\n' +
          'Commands:\n' +
          '/start - Start voice conversation\n' +
          '/help - Show help\n' +
          '/end - End current session\n' +
          '/status - Show current status'
        );
        break;

      case '/help':
        await this.sendMessage(chatId,
          '📋 *AI Voice Agent Help*\n\n' +
          'Send me a voice message and I\'ll respond with AI-powered voice.\n\n' +
          'Supported commands:\n' +
          '/start - Welcome message\n' +
          '/end - End voice session\n' +
          '/status - Show session status\n' +
          '/help - This help message'
        );
        break;

      case '/start_voice':
      case '/voice':
        await this.startVoiceSession(chatId);
        break;

      case '/end':
      case '/stop':
        await this.endVoiceSession(chatId);
        await this.sendMessage(chatId, '🛑 Voice session ended.');
        break;

      case '/status':
        const state = this.conversations.get(chatId);
        if (state) {
          await this.sendMessage(chatId, 
            `📊 *Session Status*\n\n` +
            `Session ID: ${state.sessionId}\n` +
            `Started: ${state.lastActivity.toISOString()}\n` +
            `Messages: ${state.history.length}`
          );
        } else {
          await this.sendMessage(chatId, 'ℹ️ No active voice session.');
        }
        break;

      default:
        await this.sendMessage(chatId, `❓ Unknown command: ${cmd}\nType /help for available commands.`);
    }
  }

  /**
   * Start polling for updates
   * @param {number} [interval] - Polling interval in ms
   */
  startPolling(interval = 1000) {
    let offset = 0;
    
    this.pollingInterval = setInterval(async () => {
      try {
        const updates = await this.getUpdates(offset, 100, 10);
        if (updates.result && Array.isArray(updates.result)) {
          for (const update of updates.result) {
            await this.processUpdate(update);
            offset = update.update_id + 1;
          }
        }
      } catch (error) {
        this.onError(`Polling error: ${error.message}`);
      }
    }, interval);

    this.onStatus('Telegram polling started');
    return this;
  }

  /**
   * Stop polling
   */
  stopPolling() {
    if (this.pollingInterval) {
      clearInterval(this.pollingInterval);
      this.pollingInterval = null;
      this.onStatus('Telegram polling stopped');
    }
  }

  /**
   * Cleanup resources
   */
  async cleanup() {
    this.stopPolling();
    
    // End all active sessions
    for (const [chatId] of this.conversations) {
      await this.endVoiceSession(chatId);
    }
    
    this.conversations.clear();
    this.onStatus('Telegram Voice Agent cleaned up');
  }
}

/**
 * Create a new Telegram Voice Agent instance
 * @param {TelegramVoiceAgentConfig} config - Configuration
 * @returns {TelegramVoiceAgent} Agent instance
 */
export const createTelegramVoiceAgent = (config) => new TelegramVoiceAgent(config);

export default TelegramVoiceAgent;
