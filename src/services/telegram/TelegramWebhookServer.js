/**
 * Telegram Webhook Server
 * Handles incoming Telegram updates and routes them to the Voice Agent
 */

import express from 'express';
import bodyParser from 'body-parser';
import { createTelegramVoiceAgent } from './TelegramVoiceAgent.js';

/**
 * Telegram Webhook Server Configuration
 * @typedef {Object} TelegramWebhookServerConfig
 * @property {number} port - Server port
 * @property {string} botToken - Telegram Bot Token
 * @property {string} vertexProxyUrl - Vertex AI Proxy URL
 * @property {string} [webhookPath] - Webhook path (default: /webhook)
 * @property {string} [vertexProjectId] - Google Cloud Project ID
 * @property {string} [vertexLocation] - Google Cloud Location
 * @property {string} [model] - Gemini Live model
 */

class TelegramWebhookServer {
  constructor(config = {}) {
    this.config = {
      port: config.port || 3000,
      botToken: config.botToken,
      vertexProxyUrl: config.vertexProxyUrl,
      webhookPath: config.webhookPath || '/webhook',
      vertexProjectId: config.vertexProjectId || '',
      vertexLocation: config.vertexLocation || 'us-central1',
      model: config.model || 'gemini-live-2.5-flash-native-audio'
    };

    this.app = express();
    this.server = null;
    this.agent = null;
  }

  /**
   * Initialize the server
   */
  async init() {
    // Create Telegram Voice Agent
    this.agent = createTelegramVoiceAgent({
      botToken: this.config.botToken,
      vertexProxyUrl: this.config.vertexProxyUrl,
      vertexProjectId: this.config.vertexProjectId,
      vertexLocation: this.config.vertexLocation,
      model: this.config.model,
      onStatus: (message) => console.log(`[Telegram Voice Agent] ${message}`),
      onTranscript: (transcript) => console.log(`[Transcript] ${transcript}`),
      onError: (error) => console.error(`[Error] ${error}`)
    });

    await this.agent.init();

    // Configure Express middleware
    this.app.use(bodyParser.json({ limit: '10mb' }));
    this.app.use(bodyParser.urlencoded({ extended: true, limit: '10mb' }));

    // Health check endpoint
    this.app.get('/health', (req, res) => {
      res.json({ 
        status: 'ok', 
        timestamp: new Date().toISOString(),
        bot: 'Telegram Voice Agent',
        version: '1.0.0'
      });
    });

    // Webhook endpoint
    this.app.post(this.config.webhookPath, async (req, res) => {
      try {
        const update = req.body;
        console.log('Received Telegram update:', JSON.stringify(update, null, 2));
        
        await this.agent.processUpdate(update);
        
        res.status(200).json({ status: 'ok' });
      } catch (error) {
        console.error('Error processing update:', error);
        res.status(500).json({ status: 'error', message: error.message });
      }
    });

    // Set webhook endpoint
    this.app.post('/set-webhook', async (req, res) => {
      try {
        const { url } = req.body;
        if (!url) {
          return res.status(400).json({ error: 'URL is required' });
        }
        
        const result = await this.agent.setWebhook(url);
        res.json(result);
      } catch (error) {
        res.status(500).json({ error: error.message });
      }
    });

    // Delete webhook endpoint
    this.app.post('/delete-webhook', async (req, res) => {
      try {
        const result = await this.agent.deleteWebhook();
        res.json(result);
      } catch (error) {
        res.status(500).json({ error: error.message });
      }
    });

    // Get bot info endpoint
    this.app.get('/bot-info', async (req, res) => {
      try {
        const info = await this.agent.getMe();
        res.json(info);
      } catch (error) {
        res.status(500).json({ error: error.message });
      }
    });

    // Start voice session endpoint
    this.app.post('/start-voice/:chatId', async (req, res) => {
      try {
        const { chatId } = req.params;
        const result = await this.agent.startVoiceSession(parseInt(chatId));
        res.json(result);
      } catch (error) {
        res.status(500).json({ error: error.message });
      }
    });

    // End voice session endpoint
    this.app.post('/end-voice/:chatId', async (req, res) => {
      try {
        const { chatId } = req.params;
        await this.agent.endVoiceSession(parseInt(chatId));
        res.json({ status: 'ok', chatId });
      } catch (error) {
        res.status(500).json({ error: error.message });
      }
    });

    // Get active sessions endpoint
    this.app.get('/sessions', (req, res) => {
      const sessions = Array.from(this.agent.conversations.entries()).map(([chatId, state]) => ({
        chatId,
        sessionId: state.sessionId,
        lastActivity: state.lastActivity,
        messageCount: state.history.length
      }));
      res.json({ sessions, count: sessions.length });
    });

    // Error handling middleware
    this.app.use((err, req, res, next) => {
      console.error('Unhandled error:', err);
      res.status(500).json({ error: 'Internal server error' });
    });

    console.log('Telegram Webhook Server initialized');
  }

  /**
   * Start the server
   */
  async start() {
    if (!this.config.botToken) {
      throw new Error('Telegram Bot Token is required');
    }
    if (!this.config.vertexProxyUrl) {
      throw new Error('Vertex AI Proxy URL is required');
    }

    await this.init();

    return new Promise((resolve, reject) => {
      this.server = this.app.listen(this.config.port, () => {
        console.log(`Telegram Webhook Server running on port ${this.config.port}`);
        console.log(`Webhook path: ${this.config.webhookPath}`);
        console.log(`Bot token: ${this.config.botToken.substring(0, 10)}...`);
        resolve(this);
      });

      this.server.on('error', (error) => {
        console.error('Server error:', error);
        reject(error);
      });
    });
  }

  /**
   * Stop the server
   */
  async stop() {
    if (this.server) {
      await new Promise((resolve) => this.server.close(resolve));
      this.server = null;
      console.log('Telegram Webhook Server stopped');
    }

    if (this.agent) {
      await this.agent.cleanup();
      this.agent = null;
    }
  }

  /**
   * Get the Express app (for testing)
   */
  getApp() {
    return this.app;
  }

  /**
   * Get the Telegram agent
   */
  getAgent() {
    return this.agent;
  }
}

/**
 * Create a new Telegram Webhook Server instance
 * @param {TelegramWebhookServerConfig} config - Configuration
 * @returns {TelegramWebhookServer} Server instance
 */
export const createTelegramWebhookServer = (config) => new TelegramWebhookServer(config);

export default TelegramWebhookServer;
