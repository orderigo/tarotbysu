/**
 * Telegram Voice Agent Server Entry Point
 * 
 * This server handles Telegram webhook requests and routes them
 * to the AI Voice Agent for processing via Vertex AI Gemini Live.
 * 
 * Usage:
 *   npm run start:telegram
 *   
 * Environment Variables:
 *   TELEGRAM_BOT_TOKEN - Telegram Bot Token from @BotFather
 *   VITE_VERTEX_LIVE_PROXY_URL - Supabase Edge Function URL
 *   VITE_VERTEX_PROJECT_ID - Google Cloud Project ID
 *   VITE_VERTEX_LOCATION - Google Cloud Location (default: us-central1)
 *   VITE_GEMINI_LIVE_MODEL - Gemini Live model (default: gemini-live-2.5-flash-native-audio)
 *   PORT - Server port (default: 3000)
 */

import { createTelegramWebhookServer } from '../services/telegram/TelegramWebhookServer.js';

// Configuration from environment variables
const config = {
  port: parseInt(process.env.PORT || '3000'),
  botToken: process.env.TELEGRAM_BOT_TOKEN,
  vertexProxyUrl: process.env.VITE_VERTEX_LIVE_PROXY_URL,
  vertexProjectId: process.env.VITE_VERTEX_PROJECT_ID || '',
  vertexLocation: process.env.VITE_VERTEX_LOCATION || 'us-central1',
  model: process.env.VITE_GEMINI_LIVE_MODEL || 'gemini-live-2.5-flash-native-audio'
};

// Validate configuration
function validateConfig() {
  const errors = [];
  
  if (!config.botToken) {
    errors.push('TELEGRAM_BOT_TOKEN is required. Get it from @BotFather');
  }
  
  if (!config.vertexProxyUrl) {
    errors.push('VITE_VERTEX_LIVE_PROXY_URL is required. Deploy the vertex-gemini-live function first.');
  }
  
  if (errors.length > 0) {
    console.error('❌ Configuration errors:');
    errors.forEach(err => console.error(`  - ${err}`));
    console.error('\nPlease set the required environment variables.');
    process.exit(1);
  }
  
  console.log('✅ Configuration validated');
}

// Create and start the server
async function startServer() {
  console.log('🚀 Starting Telegram Voice Agent Server...\n');
  
  // Validate configuration
  validateConfig();
  
  // Create server
  const server = createTelegramWebhookServer(config);
  
  try {
    await server.start();
    
    console.log('\n📋 Server Information:');
    console.log(`  Port: ${config.port}`);
    console.log(`  Webhook Path: /webhook`);
    console.log(`  Bot Token: ${config.botToken.substring(0, 10)}...`);
    console.log(`  Vertex Proxy: ${config.vertexProxyUrl}`);
    console.log(`  Model: ${config.model}`);
    console.log('\n✨ Server is ready!');
    console.log('\n📝 Next Steps:');
    console.log('  1. Set webhook: POST /set-webhook with {"url": "https://your-domain.com/webhook"}');
    console.log('  2. Test with: curl -X POST http://localhost:' + config.port + '/webhook -d \'{"update_id":1,"message":{"chat":{"id":123},"text":"/start"}}\'');
    
    return server;
  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
}

// Start the server
const serverPromise = startServer();

// Handle graceful shutdown
async function shutdown() {
  console.log('\n🛑 Shutting down server...');
  
  try {
    const server = await serverPromise;
    await server.stop();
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
export { serverPromise, shutdown, validateConfig };
