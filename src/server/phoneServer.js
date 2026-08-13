/**
 * Phone Server Entry Point
 * Main server for Twilio Voice Agent
 * 
 * This server handles:
 * - Twilio webhook callbacks (TwiML)
 * - REST API for call management
 * - WebSocket connections to Vertex AI
 * 
 * Usage:
 *   npm run start:phone
 *   
 * Environment Variables:
 *   TWILIO_ACCOUNT_SID - Twilio Account SID
 *   TWILIO_AUTH_TOKEN - Twilio Auth Token
 *   TWILIO_PHONE_NUMBER - Twilio phone number (E.164 format)
 *   VITE_VERTEX_LIVE_PROXY_URL - Vertex AI proxy URL
 *   VITE_VERTEX_PROJECT_ID - Google Cloud Project ID
 *   VITE_VERTEX_LOCATION - Google Cloud Location
 *   VITE_GEMINI_LIVE_MODEL - Gemini Live model
 *   PORT - Server port (default: 3001)
 *   BASE_URL - Base URL for TwiML callbacks (optional)
 */

import express from 'express';
import bodyParser from 'body-parser';
import cors from 'cors';
import { initTwilioRoutes } from './twilioRoutes.js';

// Configuration from environment variables
const config = {
  TWILIO_ACCOUNT_SID: process.env.TWILIO_ACCOUNT_SID,
  TWILIO_AUTH_TOKEN: process.env.TWILIO_AUTH_TOKEN,
  TWILIO_PHONE_NUMBER: process.env.TWILIO_PHONE_NUMBER,
  VITE_VERTEX_LIVE_PROXY_URL: process.env.VITE_VERTEX_LIVE_PROXY_URL,
  VITE_VERTEX_PROJECT_ID: process.env.VITE_VERTEX_PROJECT_ID || '',
  VITE_VERTEX_LOCATION: process.env.VITE_VERTEX_LOCATION || 'us-central1',
  VITE_GEMINI_LIVE_MODEL: process.env.VITE_GEMINI_LIVE_MODEL || 'gemini-live-2.5-flash-native-audio',
  PORT: parseInt(process.env.PORT || '3001'),
  BASE_URL: process.env.BASE_URL,
  HOST: process.env.HOST
};

// Create Express app
const app = express();
let server = null;

// Middleware
app.use(cors());
app.use(bodyParser.json({ limit: '10mb', extended: true }));
app.use(bodyParser.urlencoded({ extended: true, limit: '10mb' }));

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'Twilio Voice Agent Server',
    version: '1.0.0',
    twilioConfigured: !!(config.TWILIO_ACCOUNT_SID && config.TWILIO_AUTH_TOKEN),
    vertexConfigured: !!config.VITE_VERTEX_LIVE_PROXY_URL
  });
});

// API info endpoint
app.get('/api/info', (req, res) => {
  res.json({
    name: 'Twilio Voice Agent Server',
    version: '1.0.0',
    endpoints: {
      health: 'GET /health',
      call: 'POST /api/call',
      endCall: 'POST /api/call/end',
      calls: 'GET /api/calls',
      callDetails: 'GET /api/calls/:callSid',
      sms: 'POST /api/sms',
      twiml: {
        voice: 'GET /twiml/voice',
        stream: 'POST /twiml/stream',
        process: 'POST /twiml/process',
        ai: 'GET /twiml/ai',
        status: 'POST /twiml/status'
      }
    },
    twilio: {
      configured: !!(config.TWILIO_ACCOUNT_SID && config.TWILIO_AUTH_TOKEN),
      phoneNumber: config.TWILIO_PHONE_NUMBER ? `${config.TWILIO_PHONE_NUMBER.substring(0, 4)}...${config.TWILIO_PHONE_NUMBER.slice(-4)}` : null
    },
    vertex: {
      configured: !!config.VITE_VERTEX_LIVE_PROXY_URL,
      proxyUrl: config.VITE_VERTEX_LIVE_PROXY_URL ? new URL(config.VITE_VERTEX_LIVE_PROXY_URL).hostname : null
    }
  });
});

// Initialize Twilio routes
const twilioRouter = initTwilioRoutes(config);
app.use('/', twilioRouter);

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    message: 'Twilio Voice Agent Server',
    documentation: '/api/info',
    health: '/health'
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    error: 'Not Found',
    message: `Endpoint ${req.method} ${req.path} not found`
  });
});

// Error handler
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({
    error: 'Internal Server Error',
    message: process.env.NODE_ENV === 'development' ? err.message : 'An error occurred'
  });
});

// Start server
async function startServer() {
  console.log('🚀 Starting Twilio Voice Agent Server...\n');
  
  // Validate required configuration
  const errors = [];
  if (!config.TWILIO_ACCOUNT_SID) errors.push('TWILIO_ACCOUNT_SID is missing');
  if (!config.TWILIO_AUTH_TOKEN) errors.push('TWILIO_AUTH_TOKEN is missing');
  if (!config.TWILIO_PHONE_NUMBER) errors.push('TWILIO_PHONE_NUMBER is missing');
  if (!config.VITE_VERTEX_LIVE_PROXY_URL) errors.push('VITE_VERTEX_LIVE_PROXY_URL is missing');
  
  if (errors.length > 0) {
    console.warn('⚠️  Configuration warnings:');
    errors.forEach(err => console.warn(`  - ${err}`));
    console.warn('\nTwilio Voice Agent will not work without these variables.\n');
  } else {
    console.log('✅ All required configuration is present');
  }
  
  // Start HTTP server
  return new Promise((resolve, reject) => {
    server = app.listen(config.PORT, () => {
      console.log('\n📞 Twilio Voice Agent Server is running!');
      console.log('\n📋 Server Information:');
      console.log(`  Port: ${config.PORT}`);
      console.log(`  Environment: ${process.env.NODE_ENV || 'development'}`);
      
      if (config.TWILIO_PHONE_NUMBER) {
        console.log(`  Twilio Number: ${config.TWILIO_PHONE_NUMBER}`);
      }
      
      if (config.VITE_VERTEX_LIVE_PROXY_URL) {
        const url = new URL(config.VITE_VERTEX_LIVE_PROXY_URL);
        console.log(`  Vertex Proxy: ${url.hostname}`);
      }
      
      console.log('\n🌐 Endpoints:');
      console.log(`  Health: http://localhost:${config.PORT}/health`);
      console.log(`  API Info: http://localhost:${config.PORT}/api/info`);
      console.log(`  TwiML Voice: http://localhost:${config.PORT}/twiml/voice`);
      console.log(`  TwiML Status: http://localhost:${config.PORT}/twiml/status`);
      
      console.log('\n📝 API Examples:');
      console.log(`  Make call: POST /api/call`);
      console.log(`    Body: {"to": "+959123456789"}`);
      console.log(`  List calls: GET /api/calls`);
      console.log(`  Send SMS: POST /api/sms`);
      console.log(`    Body: {"to": "+959123456789", "message": "Hello"}`);
      
      console.log('\n✨ Server is ready!');
      
      resolve(server);
    });
    
    server.on('error', (error) => {
      console.error('❌ Server error:', error);
      reject(error);
    });
  });
}

// Start the server
const serverPromise = startServer();

// Handle graceful shutdown
async function shutdown() {
  console.log('\n🛑 Shutting down Twilio Voice Agent Server...');
  
  try {
    const serverInstance = await serverPromise;
    
    // Close server
    if (serverInstance) {
      await new Promise((resolve) => serverInstance.close(resolve));
      server = null;
    }
    
    console.log('✅ Server stopped gracefully');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error during shutdown:', error);
    process.exit(1);
  }
}

// Listen for termination signals
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  console.error('❌ Uncaught Exception:', error);
  shutdown();
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
  console.error('❌ Unhandled Rejection at:', promise, 'reason:', reason);
});

// Export for testing
export { app, serverPromise, shutdown, config };
