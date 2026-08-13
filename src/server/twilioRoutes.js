/**
 * Twilio Routes for Express Server
 * Handles TwiML callbacks and webhook endpoints for Twilio
 */

import express from 'express';
import { createTwilioVoiceAgent } from '../services/phone/TwilioVoiceAgent.js';

// Create router
const router = express.Router();

// Initialize Twilio Voice Agent (will be set after config is loaded)
let twilioAgent = null;

/**
 * Initialize Twilio routes with configuration
 * @param {Object} config - Configuration object
 */
export function initTwilioRoutes(config) {
  twilioAgent = createTwilioVoiceAgent({
    accountSid: config.TWILIO_ACCOUNT_SID,
    authToken: config.TWILIO_AUTH_TOKEN,
    twilioNumber: config.TWILIO_PHONE_NUMBER,
    vertexProxyUrl: config.VITE_VERTEX_LIVE_PROXY_URL,
    vertexProjectId: config.VITE_VERTEX_PROJECT_ID,
    vertexLocation: config.VITE_VERTEX_LOCATION,
    model: config.VITE_GEMINI_LIVE_MODEL,
    baseUrl: config.BASE_URL || `https://${config.HOST || 'localhost:3000'}`,
    onStatus: (msg) => console.log(`[Twilio] ${msg}`),
    onTranscript: (txt) => console.log(`[Transcript] ${txt}`),
    onError: (err) => console.error(`[Twilio Error] ${err}`)
  });
  
  // Validate configuration
  try {
    twilioAgent.validateConfig();
    console.log('✅ Twilio Voice Agent configuration validated');
  } catch (error) {
    console.warn(`⚠️ Twilio Voice Agent: ${error.message}`);
    console.warn('Twilio routes will not work without proper configuration');
  }
  
  return router;
}

/**
 * GET /twiml/voice - Initial voice response
 * Called when a call is answered
 */
router.get('/twiml/voice', async (req, res) => {
  try {
    const { callSid } = req.query;
    
    if (!callSid) {
      return res.status(400).send('Missing callSid parameter');
    }
    
    const twiml = twilioAgent.generateInitialTwiML(callSid);
    res.type('text/xml');
    res.send(twiml);
    
  } catch (error) {
    console.error('Error generating voice TwiML:', error);
    const twiml = new (require('twilio').twiml.VoiceResponse)();
    twiml.say('Sorry, an error occurred. Please try again later.');
    res.type('text/xml');
    res.send(twiml.toString());
  }
});

/**
 * POST /twiml/stream - Handle audio stream
 * Called when audio is streamed from Twilio
 */
router.post('/twiml/stream', async (req, res) => {
  try {
    const streamData = req.body;
    
    // Handle stream events
    if (streamData.event === 'start') {
      // Stream started
      console.log(`Stream started: ${streamData.streamSid}`);
      res.status(200).send('OK');
      return;
    }
    
    if (streamData.event === 'stop') {
      // Stream stopped
      console.log(`Stream stopped: ${streamData.streamSid}`);
      res.status(200).send('OK');
      return;
    }
    
    if (streamData.event === 'media') {
      // Process audio data
      await twilioAgent.processAudioStream(streamData);
      res.status(200).send('OK');
      return;
    }
    
    res.status(200).send('OK');
    
  } catch (error) {
    console.error('Error processing stream:', error);
    res.status(500).send('Error processing stream');
  }
});

/**
 * POST /twiml/process - Process recorded audio
 * Fallback for when streaming is not available
 */
router.post('/twiml/process', async (req, res) => {
  try {
    const { callSid, RecordingUrl, SpeechResult } = req.body;
    
    if (!callSid) {
      return res.status(400).send('Missing callSid parameter');
    }
    
    // If we have speech recognition results
    if (SpeechResult) {
      const twiml = new (require('twilio').twiml.VoiceResponse)();
      twiml.say({
        voice: 'Polly.Amy',
        language: 'en-US'
      }, `You said: ${SpeechResult}. I am processing this.`);
      
      // Continue with AI processing
      twiml.redirect(`${req.protocol}://${req.get('host')}/twiml/ai?callSid=${callSid}&text=${encodeURIComponent(SpeechResult)}`);
      
      res.type('text/xml');
      return res.send(twiml.toString());
    }
    
    // If we have a recording URL
    if (RecordingUrl) {
      // In a full implementation, we would:
      // 1. Download the recording
      // 2. Convert to PCM 16kHz
      // 3. Send to Vertex AI
      // 4. Get response
      // 5. Play response
      
      const twiml = new (require('twilio').twiml.VoiceResponse)();
      twiml.say({
        voice: 'Polly.Amy',
        language: 'en-US'
      }, 'Thank you. I am processing your message.');
      
      // Redirect to AI processing
      twiml.redirect(`${req.protocol}://${req.get('host')}/twiml/ai?callSid=${callSid}&recordingUrl=${encodeURIComponent(RecordingUrl)}`);
      
      res.type('text/xml');
      return res.send(twiml.toString());
    }
    
    // Default response
    const twiml = new (require('twilio').twiml.VoiceResponse)();
    twiml.say('Sorry, I did not receive any audio. Please try again.');
    twiml.record({
      action: `${req.protocol}://${req.get('host')}/twiml/process?callSid=${callSid}`,
      maxLength: 30,
      finishOnKey: '#'
    });
    
    res.type('text/xml');
    res.send(twiml.toString());
    
  } catch (error) {
    console.error('Error processing recording:', error);
    const twiml = new (require('twilio').twiml.VoiceResponse)();
    twiml.say('Sorry, an error occurred. Please try again.');
    res.type('text/xml');
    res.send(twiml.toString());
  }
});

/**
 * GET /twiml/ai - AI processing endpoint
 * Called after receiving user input
 */
router.get('/twiml/ai', async (req, res) => {
  try {
    const { callSid, text, recordingUrl } = req.query;
    
    if (!callSid) {
      return res.status(400).send('Missing callSid parameter');
    }
    
    const twiml = new (require('twilio').twiml.VoiceResponse)();
    
    // If we have text from speech recognition
    if (text) {
      // In a full implementation, send text to Vertex AI
      // and get a response
      twiml.say({
        voice: 'Polly.Amy',
        language: 'en-US'
      }, `I heard: ${text}. This is a demo response.`);
    }
    
    // If we have a recording URL
    if (recordingUrl) {
      twiml.say({
        voice: 'Polly.Amy',
        language: 'en-US'
      }, 'I received your voice message. Processing...');
    }
    
    // Continue with more recording
    twiml.record({
      action: `${req.protocol}://${req.get('host')}/twiml/process?callSid=${callSid}`,
      maxLength: 30,
      finishOnKey: '#'
    });
    
    res.type('text/xml');
    res.send(twiml.toString());
    
  } catch (error) {
    console.error('Error in AI endpoint:', error);
    const twiml = new (require('twilio').twiml.VoiceResponse)();
    twiml.say('Sorry, an error occurred in AI processing.');
    res.type('text/xml');
    res.send(twiml.toString());
  }
});

/**
 * POST /twiml/status - Handle call status updates
 */
router.post('/twiml/status', async (req, res) => {
  try {
    const { CallSid, CallStatus } = req.body;
    
    if (!CallSid || !CallStatus) {
      return res.status(400).send('Missing CallSid or CallStatus');
    }
    
    await twilioAgent.handleCallStatus(CallSid, CallStatus);
    res.status(200).send('OK');
    
  } catch (error) {
    console.error('Error handling call status:', error);
    res.status(500).send('Error handling call status');
  }
});

/**
 * POST /api/call - Make an outbound call
 */
router.post('/api/call', async (req, res) => {
  try {
    const { to, from } = req.body;
    
    if (!to) {
      return res.status(400).json({ error: 'Phone number (to) is required' });
    }
    
    const result = await twilioAgent.makeCall(to, from);
    res.json(result);
    
  } catch (error) {
    console.error('Error making call:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * POST /api/call/end - End a call
 */
router.post('/api/call/end', async (req, res) => {
  try {
    const { callSid } = req.body;
    
    if (!callSid) {
      return res.status(400).json({ error: 'Call SID is required' });
    }
    
    const result = await twilioAgent.endCall(callSid);
    res.json({ success: result });
    
  } catch (error) {
    console.error('Error ending call:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/calls - List active calls
 */
router.get('/api/calls', async (req, res) => {
  try {
    const calls = twilioAgent.getActiveCalls();
    res.json({ calls, count: calls.length });
  } catch (error) {
    console.error('Error getting active calls:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/calls/:callSid - Get call details
 */
router.get('/api/calls/:callSid', async (req, res) => {
  try {
    const { callSid } = req.params;
    const callDetails = twilioAgent.getCallDetails(callSid);
    
    if (!callDetails) {
      return res.status(404).json({ error: 'Call not found' });
    }
    
    res.json(callDetails);
  } catch (error) {
    console.error('Error getting call details:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * POST /api/sms - Send SMS
 */
router.post('/api/sms', async (req, res) => {
  try {
    const { to, message } = req.body;
    
    if (!to || !message) {
      return res.status(400).json({ error: 'Both to and message are required' });
    }
    
    const result = await twilioAgent.sendSMS(to, message);
    res.json(result);
    
  } catch (error) {
    console.error('Error sending SMS:', error);
    res.status(500).json({ error: error.message });
  }
});

export default router;
