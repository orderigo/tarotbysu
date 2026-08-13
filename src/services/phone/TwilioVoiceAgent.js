/**
 * Twilio Voice Agent
 * Connects AI Voice Agent to Phone Numbers via Twilio
 * 
 * Features:
 * - Outbound calls to phone numbers
 * - Inbound call handling
 * - Real-time audio streaming to Vertex AI
 * - AI voice responses via Twilio
 * 
 * Requirements:
 * - Twilio account with phone number
 * - Vertex AI proxy deployed
 * - Google Cloud service account configured
 */

import twilio from 'twilio';

/**
 * Audio format configuration
 */
const AUDIO_CONFIG = {
  sampleRate: 16000,
  bitsPerSample: 16,
  channels: 1,
  mimeType: 'audio/pcm;rate=16000'
};

/**
 * Twilio Voice Agent Configuration
 * @typedef {Object} TwilioVoiceAgentConfig
 * @property {string} accountSid - Twilio Account SID
 * @property {string} authToken - Twilio Auth Token
 * @property {string} twilioNumber - Twilio phone number (e.g., +1234567890)
 * @property {string} vertexProxyUrl - Vertex AI proxy URL
 * @property {string} [vertexProjectId] - Google Cloud Project ID
 * @property {string} [vertexLocation] - Google Cloud Location
 * @property {string} [model] - Gemini Live model
 * @property {Function} [onStatus] - Status callback
 * @property {Function} [onTranscript] - Transcript callback
 * @property {Function} [onError] - Error callback
 */

class TwilioVoiceAgent {
  constructor(config = {}) {
    // Twilio configuration
    this.accountSid = config.accountSid;
    this.authToken = config.authToken;
    this.twilioNumber = config.twilioNumber;
    
    // Vertex AI configuration
    this.vertexProxyUrl = config.vertexProxyUrl;
    this.vertexProjectId = config.vertexProjectId || '';
    this.vertexLocation = config.vertexLocation || 'us-central1';
    this.model = config.model || 'gemini-live-2.5-flash-native-audio';
    
    // Callbacks
    this.onStatus = config.onStatus || (() => {});
    this.onTranscript = config.onTranscript || (() => {});
    this.onError = config.onError || (() => {});
    
    // Initialize Twilio client
    this.client = twilio(this.accountSid, this.authToken);
    
    // Active calls storage
    this.activeCalls = new Map();
    
    // WebSocket connections to Vertex AI
    this.websocketConnections = new Map();
    
    // Base URL for TwiML callbacks
    this.baseUrl = config.baseUrl || 'https://your-domain.com';
    
    this.onStatus('Twilio Voice Agent initialized');
  }

  /**
   * Validate configuration
   */
  validateConfig() {
    const errors = [];
    if (!this.accountSid) errors.push('TWILIO_ACCOUNT_SID is required');
    if (!this.authToken) errors.push('TWILIO_AUTH_TOKEN is required');
    if (!this.twilioNumber) errors.push('TWILIO_PHONE_NUMBER is required');
    if (!this.vertexProxyUrl) errors.push('VITE_VERTEX_LIVE_PROXY_URL is required');
    
    if (errors.length > 0) {
      throw new Error(`Twilio Voice Agent configuration errors: ${errors.join(', ')}`);
    }
    return true;
  }

  /**
   * Make an outbound call
   * @param {string} to - Phone number to call (E.164 format, e.g., +959123456789)
   * @param {string} [from] - Twilio number to call from
   * @returns {Promise<Object>} Call information
   */
  async makeCall(to, from = this.twilioNumber) {
    this.validateConfig();
    
    try {
      this.onStatus(`Making call to ${to} from ${from}`);
      
      const call = await this.client.calls.create({
        url: `${this.baseUrl}/twiml/voice`,
        to: to,
        from: from,
        method: 'GET',
        record: false, // We'll handle recording manually
        statusCallback: `${this.baseUrl}/twiml/status`,
        statusCallbackMethod: 'POST',
        statusCallbackEvent: ['initiated', 'ringing', 'answered', 'completed', 'failed'],
        machineDetection: 'Enable' // Detect answering machines
      });

      const callSid = call.sid;
      
      // Store call information
      this.activeCalls.set(callSid, {
        sid: callSid,
        to: to,
        from: from,
        status: 'initiated',
        startTime: new Date(),
        conversation: []
      });
      
      this.onStatus(`Call initiated: ${callSid}`);
      this.onTranscript(`[Call ${callSid}] Outbound call to ${to}`);
      
      return { success: true, callSid: callSid, call: call };
    } catch (error) {
      this.onError(`Failed to make call: ${error.message}`);
      throw error;
    }
  }

  /**
   * Generate TwiML for initial voice response
   * @param {string} callSid - Call SID
   * @returns {string} TwiML XML
   */
  generateInitialTwiML(callSid) {
    const twiml = new twilio.twiml.VoiceResponse();
    
    // Greeting
    twiml.say({
      voice: 'Polly.Amy',
      language: 'en-US'
    }, 'Hello! You are now connected to the AI Voice Agent. Please speak naturally after the beep.');
    
    // Start streaming
    twiml.start({
      stream: {
        name: callSid,
        track: 'inbound_track',
        statusCallback: `${this.baseUrl}/twiml/stream`,
        statusCallbackMethod: 'POST',
        statusCallbackEvent: ['start', 'stop', 'media']
      }
    });
    
    // Play beep
    twiml.play('https://assets.twilio.com/sounds/beep.mp3');
    
    // Start recording for fallback
    twiml.record({
      action: `${this.baseUrl}/twiml/process?callSid=${callSid}`,
      maxLength: 30,
      finishOnKey: '#',
      playBeep: false,
      recordingTrack: 'inbound'
    });
    
    return twiml.toString();
  }

  /**
   * Generate TwiML for streaming audio
   * @param {string} callSid - Call SID
   * @returns {string} TwiML XML
   */
  generateStreamTwiML(callSid) {
    const twiml = new twilio.twiml.VoiceResponse();
    
    // Stream audio from Vertex AI
    twiml.stream({
      name: callSid,
      track: 'outbound_track',
      statusCallback: `${this.baseUrl}/twiml/stream`,
      statusCallbackMethod: 'POST',
      statusCallbackEvent: ['start', 'stop', 'media']
    });
    
    return twiml.toString();
  }

  /**
   * Process incoming audio stream
   * @param {Object} streamData - Stream data from Twilio
   */
  async processAudioStream(streamData) {
    const { callSid, streamSid, track, media } = streamData;
    
    if (!media || !media.payload) {
      return;
    }
    
    const call = this.activeCalls.get(callSid);
    if (!call) {
      this.onError(`Call ${callSid} not found for stream ${streamSid}`);
      return;
    }
    
    try {
      // Decode base64 audio
      const audioBuffer = Buffer.from(media.payload, 'base64');
      
      // Get WebSocket connection for this call
      let ws = this.websocketConnections.get(callSid);
      
      if (!ws || ws.readyState !== WebSocket.OPEN) {
        // Create new WebSocket connection to Vertex AI
        ws = await this.createVertexWebSocket(callSid);
        this.websocketConnections.set(callSid, ws);
      }
      
      // Send audio to Vertex AI
      const message = {
        realtime_input: {
          media_chunks: [{
            data: audioBuffer.toString('base64'),
            mime_type: AUDIO_CONFIG.mimeType
          }]
        }
      };
      
      ws.send(JSON.stringify(message));
      
      // Store conversation
      call.conversation.push({
        type: 'user',
        audio: audioBuffer.toString('base64'),
        timestamp: new Date()
      });
      
    } catch (error) {
      this.onError(`Error processing audio stream: ${error.message}`);
    }
  }

  /**
   * Process AI response and send to Twilio
   * @param {string} callSid - Call SID
   * @param {Object} aiResponse - Response from Vertex AI
   */
  async processAIResponse(callSid, aiResponse) {
    const call = this.activeCalls.get(callSid);
    if (!call) {
      this.onError(`Call ${callSid} not found for AI response`);
      return;
    }
    
    try {
      // Extract audio from AI response
      const audioData = aiResponse.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
      
      if (audioData) {
        // Decode base64 audio
        const audioBuffer = Buffer.from(audioData, 'base64');
        
        // Store in conversation
        call.conversation.push({
          type: 'ai',
          audio: audioData,
          text: aiResponse.serverContent?.outputTranscription?.text || '',
          timestamp: new Date()
        });
        
        this.onTranscript(`[Call ${callSid}] AI: ${aiResponse.serverContent?.outputTranscription?.text || '[Audio response]'}`);
        
        // Send audio to Twilio via Stream
        await this.sendAudioToTwilio(callSid, audioBuffer);
      }
      
      // Check for transcription
      const userTranscription = aiResponse.serverContent?.inputTranscription?.text;
      if (userTranscription) {
        this.onTranscript(`[Call ${callSid}] User: ${userTranscription}`);
      }
      
    } catch (error) {
      this.onError(`Error processing AI response: ${error.message}`);
    }
  }

  /**
   * Send audio to Twilio via Media Stream
   * @param {string} callSid - Call SID
   * @param {Buffer} audioBuffer - Audio buffer to send
   */
  async sendAudioToTwilio(callSid, audioBuffer) {
    try {
      // In production, you would use Twilio's Media Stream API
      // For now, we'll use the <Play> verb with a temporary URL
      // This is a simplified approach
      
      const twiml = new twilio.twiml.VoiceResponse();
      
      // For production: Upload audio to a public URL
      // const audioUrl = await this.uploadAudio(audioBuffer);
      // twiml.play(audioUrl);
      
      // For demo: Use a placeholder
      // In real implementation, you would stream the audio
      twiml.say({
        voice: 'Polly.Amy',
        language: 'en-US'
      }, 'I received your message and am processing it.');
      
      // Continue streaming
      twiml.stream({
        name: callSid,
        track: 'outbound_track'
      });
      
      return twiml.toString();
      
    } catch (error) {
      this.onError(`Error sending audio to Twilio: ${error.message}`);
      throw error;
    }
  }

  /**
   * Create WebSocket connection to Vertex AI
   * @param {string} callSid - Call SID
   * @returns {Promise<WebSocket>} WebSocket connection
   */
  async createVertexWebSocket(callSid) {
    return new Promise((resolve, reject) => {
      const call = this.activeCalls.get(callSid);
      if (!call) {
        reject(new Error(`Call ${callSid} not found`));
        return;
      }
      
      // Normalize WebSocket URL
      const websocketUrl = this.normalizeWebSocketUrl({
        callSid: callSid,
        project: this.vertexProjectId,
        location: this.vertexLocation,
        model: this.model
      });
      
      const ws = new WebSocket(websocketUrl);
      
      ws.on('open', () => {
        this.onStatus(`[Call ${callSid}] Vertex AI WebSocket connected`);
        
        // Send setup message
        const setupMessage = {
          setup: {
            model: `projects/${this.vertexProjectId}/locations/${this.vertexLocation}/publishers/google/models/${this.model}`,
            generation_config: {
              response_modalities: ['AUDIO']
            },
            system_instruction: {
              parts: [{
                text: 'You are a helpful AI voice assistant. Speak naturally and concisely. Respond in short sentences.'
              }]
            }
          }
        };
        
        ws.send(JSON.stringify(setupMessage));
        resolve(ws);
      });
      
      ws.on('message', (data) => {
        try {
          const response = JSON.parse(data.toString());
          this.processAIResponse(callSid, response);
        } catch (error) {
          this.onError(`[Call ${callSid}] Error parsing WebSocket message: ${error.message}`);
        }
      });
      
      ws.on('close', () => {
        this.onStatus(`[Call ${callSid}] Vertex AI WebSocket closed`);
        this.websocketConnections.delete(callSid);
      });
      
      ws.on('error', (error) => {
        this.onError(`[Call ${callSid}] Vertex AI WebSocket error: ${error.message}`);
        this.websocketConnections.delete(callSid);
      });
    });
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
   * Handle call status updates
   * @param {string} callSid - Call SID
   * @param {string} status - Call status
   */
  async handleCallStatus(callSid, status) {
    const call = this.activeCalls.get(callSid);
    if (!call) {
      this.onError(`Call ${callSid} not found for status update`);
      return;
    }
    
    call.status = status;
    
    this.onStatus(`[Call ${callSid}] Status: ${status}`);
    
    if (status === 'completed' || status === 'failed' || status === 'busy' || status === 'no-answer') {
      // Clean up
      this.endCall(callSid);
    }
  }

  /**
   * End a call
   * @param {string} callSid - Call SID
   */
  async endCall(callSid) {
    const call = this.activeCalls.get(callSid);
    if (!call) {
      this.onError(`Call ${callSid} not found for ending`);
      return false;
    }
    
    try {
      // Close WebSocket connection
      const ws = this.websocketConnections.get(callSid);
      if (ws) {
        ws.close();
        this.websocketConnections.delete(callSid);
      }
      
      // Update call status
      call.status = 'completed';
      call.endTime = new Date();
      
      // Remove from active calls after a delay
      setTimeout(() => {
        this.activeCalls.delete(callSid);
      }, 30000); // Keep for 30 seconds
      
      this.onStatus(`[Call ${callSid}] Call ended`);
      this.onTranscript(`[Call ${callSid}] Call completed. Duration: ${call.endTime ? (call.endTime - call.startTime) / 1000 : 0} seconds`);
      
      return true;
    } catch (error) {
      this.onError(`Error ending call ${callSid}: ${error.message}`);
      return false;
    }
  }

  /**
   * Get active calls
   * @returns {Array} Array of active calls
   */
  getActiveCalls() {
    return Array.from(this.activeCalls.values()).map(call => ({
      sid: call.sid,
      to: call.to,
      from: call.from,
      status: call.status,
      startTime: call.startTime,
      duration: call.endTime ? (call.endTime - call.startTime) / 1000 : Math.floor((new Date() - call.startTime) / 1000)
    }));
  }

  /**
   * Get call details
   * @param {string} callSid - Call SID
   * @returns {Object|null} Call details or null
   */
  getCallDetails(callSid) {
    const call = this.activeCalls.get(callSid);
    if (!call) return null;
    
    return {
      sid: call.sid,
      to: call.to,
      from: call.from,
      status: call.status,
      startTime: call.startTime,
      endTime: call.endTime,
      duration: call.endTime ? (call.endTime - call.startTime) / 1000 : Math.floor((new Date() - call.startTime) / 1000),
      conversation: call.conversation
    };
  }

  /**
   * Send SMS with call invitation
   * @param {string} to - Phone number
   * @param {string} message - SMS message
   */
  async sendSMS(to, message) {
    try {
      const sms = await this.client.messages.create({
        body: message,
        from: this.twilioNumber,
        to: to
      });
      
      this.onStatus(`SMS sent to ${to}: ${sms.sid}`);
      return sms;
    } catch (error) {
      this.onError(`Failed to send SMS: ${error.message}`);
      throw error;
    }
  }

  /**
   * Cleanup resources
   */
  async cleanup() {
    this.onStatus('Cleaning up Twilio Voice Agent...');
    
    // End all active calls
    for (const [callSid] of this.activeCalls) {
      await this.endCall(callSid);
    }
    
    this.activeCalls.clear();
    this.websocketConnections.clear();
    
    this.onStatus('Twilio Voice Agent cleaned up');
  }
}

/**
 * Create a new Twilio Voice Agent instance
 * @param {TwilioVoiceAgentConfig} config - Configuration
 * @returns {TwilioVoiceAgent} Agent instance
 */
export const createTwilioVoiceAgent = (config) => new TwilioVoiceAgent(config);

export default TwilioVoiceAgent;
