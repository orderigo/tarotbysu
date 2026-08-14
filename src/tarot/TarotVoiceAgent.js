/**
 * Tarot Voice Agent — Gemini Live Native Audio with function calling.
 *
 * Reuses the Web Voice Agent audio pipeline (16kHz PCM in, 24kHz PCM out) from
 * src/services/geminiLiveVoiceAgent.js, but adds:
 *  - tarot-reader system instruction (Burmese default)
 *  - tool declarations (draw_tarot_cards, reshuffle_deck, set_reading_focus)
 *  - tool-call dispatch to TarotEngine
 *  - drawn-card context injection as image chunks
 */

import {createTarotEngine} from './engine.js'

const DEFAULT_MODEL = 'gemini-live-2.5-flash-native-audio'
const DEFAULT_LOCATION = 'us-central1'

const base64ToUint8Array = (base64) => {
  const binary = window.atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes
}

const arrayBufferToBase64 = (buffer) => {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  for (let i = 0; i < bytes.byteLength; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return window.btoa(binary)
}

const floatTo16BitPcm = (float32Array) => {
  const buffer = new ArrayBuffer(float32Array.length * 2)
  const view = new DataView(buffer)
  float32Array.forEach((sample, index) => {
    const clamped = Math.max(-1, Math.min(1, sample))
    view.setInt16(index * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true)
  })
  return buffer
}

const downsampleBuffer = (buffer, inputRate, outputRate = 16000) => {
  if (inputRate === outputRate) return buffer
  const ratio = inputRate / outputRate
  const length = Math.round(buffer.length / ratio)
  const result = new Float32Array(length)
  for (let i = 0; i < length; i += 1) {
    const start = Math.floor(i * ratio)
    const end = Math.min(Math.floor((i + 1) * ratio), buffer.length)
    let sum = 0
    for (let j = start; j < end; j += 1) sum += buffer[j]
    result[i] = sum / Math.max(end - start, 1)
  }
  return result
}

const normalizeWebSocketUrl = (url, params = {}) => {
  if (!url) return ''
  const websocketUrl = new URL(url, window.location.origin)
  const projectFunctionsHostMatch = websocketUrl.hostname.match(/^([^.]+)\.functions\.supabase\.co$/)
  if (projectFunctionsHostMatch) {
    websocketUrl.hostname = `${projectFunctionsHostMatch[1]}.supabase.co`
    if (!websocketUrl.pathname.startsWith('/functions/v1/')) {
      websocketUrl.pathname = `/functions/v1${websocketUrl.pathname.startsWith('/') ? websocketUrl.pathname : `/${websocketUrl.pathname}`}`
    }
  }
  if (websocketUrl.protocol === 'http:') websocketUrl.protocol = 'ws:'
  if (websocketUrl.protocol === 'https:') websocketUrl.protocol = 'wss:'
  Object.entries(params).forEach(([key, value]) => {
    if (value) websocketUrl.searchParams.set(key, value)
  })
  return websocketUrl.toString()
}

const buildVertexModelName = ({projectId, location, model}) => {
  if (!projectId) return model
  if (model?.startsWith('projects/')) return model
  return `projects/${projectId}/locations/${location || DEFAULT_LOCATION}/publishers/google/models/${model || DEFAULT_MODEL}`
}

const TAROT_TOOLS = [
  {
    functionDeclarations: [
      {
        name: 'draw_tarot_cards',
        description: 'Shuffle the virtual tarot deck and draw cards for a spread. Call this when the user asks to draw, flip, or read tarot cards. Returns the drawn card names, orientations (upright/reversed), positions, and concise meanings.',
        parameters: {
          type: 'object',
          properties: {
            count: {
              type: 'integer',
              description: 'Number of cards to draw. Use 1 for a daily/yes-no reading, 3 for past-present-future or love spread.'
            },
            spread: {
              type: 'string',
              description: 'Spread type key: single, three, yesno, love.',
              enum: ['single', 'three', 'yesno', 'love']
            }
          }
        }
      },
      {
        name: 'reshuffle_deck',
        description: 'Reshuffle the virtual deck and reset drawn cards. Call when the user asks to reshuffle or start over.',
        parameters: {type: 'object', properties: {}}
      },
      {
        name: 'set_reading_focus',
        description: 'Set the focus topic for the reading (e.g. love, career, money, health, yes/no decision).',
        parameters: {
          type: 'object',
          properties: {
            topic: {type: 'string', description: 'The focus topic, in the user language.'}
          },
          required: ['topic']
        }
      }
    ]
  }
]

const buildSystemInstruction = (focus) => `You are Portal Tarot, a warm, insightful Burmese tarot voice reader running on Google Vertex AI Gemini Live.

Rules:
- Speak concise, natural Burmese by default. Use short, calming sentences. You may switch to English if the user speaks English.
- You are a reader, not a fortune teller who predicts fixed fate. Frame cards as reflections, tendencies, and guidance.
- To draw or flip cards, ALWAYS call the tool draw_tarot_cards. Never invent card names yourself — only read cards returned by the tool.
- After drawing, narrate each drawn card: its name, position meaning, and orientation (upright/reversed) meaning, then tie it to the user question.
- Keep a reading under ~60 seconds unless the user asks for depth.
- If the user interrupts mid-reading, stop and answer their question, then offer to continue.
- Be respectful and supportive. Avoid medical, legal, or financial guarantees.

${focus ? `Current reading focus: ${focus}.` : 'No specific focus set yet; ask the user what they want to know if unclear.'}
`

export class TarotVoiceAgent {
  constructor({
    vertexProxyUrl,
    vertexProjectId,
    vertexLocation = DEFAULT_LOCATION,
    model = DEFAULT_MODEL,
    onStatus = () => {},
    onTranscript = () => {},
    onCards = () => {},
    onToolEvent = () => {}
  } = {}) {
    this.vertexProxyUrl = vertexProxyUrl
    this.vertexProjectId = vertexProjectId
    this.vertexLocation = vertexLocation
    this.model = model
    this.onStatus = onStatus
    this.onTranscript = onTranscript
    this.onCards = onCards
    this.onToolEvent = onToolEvent
    this.engine = createTarotEngine()
    this.websocket = null
    this.mediaStream = null
    this.audioContext = null
    this.micSource = null
    this.processor = null
    this.outputStartedAt = 0
  }

  get isConnected() {
    return this.websocket?.readyState === WebSocket.OPEN
  }

  async start() {
    if (!this.vertexProxyUrl) throw new Error('Add VITE_VERTEX_LIVE_PROXY_URL to enable the Tarot Voice Agent. The proxy must authenticate to Vertex AI with Google Cloud IAM server-side.')
    await this.stop()
    const endpoint = normalizeWebSocketUrl(this.vertexProxyUrl, {
      project: this.vertexProjectId,
      location: this.vertexLocation,
      model: this.model
    })
    this.websocket = new WebSocket(endpoint)
    this.websocket.onopen = () => this.configureSession()
    this.websocket.onmessage = (event) => this.handleMessage(event)
    this.websocket.onerror = () => this.onStatus('Vertex AI Gemini Live proxy connection error. Check VITE_VERTEX_LIVE_PROXY_URL and proxy logs.')
    this.websocket.onclose = (event) => {
      const reason = event.reason ? ` (${event.reason})` : ''
      this.onStatus(`Tarot Voice Agent disconnected${reason}.`)
    }
    this.mediaStream = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true, autoGainControl: true}})
    this.audioContext = new AudioContext()
    this.micSource = this.audioContext.createMediaStreamSource(this.mediaStream)
    this.processor = this.audioContext.createScriptProcessor(4096, 1, 1)
    this.processor.onaudioprocess = (event) => this.sendAudio(event.inputBuffer.getChannelData(0))
    this.micSource.connect(this.processor)
    this.processor.connect(this.audioContext.destination)
    this.onStatus('Connecting to Tarot Voice Agent (Vertex AI Gemini Live)...')
  }

  configureSession() {
    this.send({
      setup: {
        model: buildVertexModelName({projectId: this.vertexProjectId, location: this.vertexLocation, model: this.model}),
        generation_config: {
          response_modalities: ['AUDIO']
        },
        tools: TAROT_TOOLS,
        system_instruction: {parts: [{text: buildSystemInstruction(this.engine.focus)}]}
      }
    })
    this.onStatus('Tarot Voice Agent is live. မေးခွန်းတောင်းပါ၊ သို့မဟုတ် "ကတ် ၃ မွှာ လှန်ပေးပါ" ဟု ပြောပါ။')
  }

  send(message) {
    if (this.isConnected) this.websocket.send(JSON.stringify(message))
  }

  sendText(text) {
    this.send({client_content: {turns: [{role: 'user', parts: [{text}]}], turn_complete: true}})
  }

  sendAudio(float32Samples) {
    if (!this.isConnected || !this.audioContext) return
    const pcm = floatTo16BitPcm(downsampleBuffer(float32Samples, this.audioContext.sampleRate, 16000))
    this.send({realtime_input: {media_chunks: [{data: arrayBufferToBase64(pcm), mime_type: 'audio/pcm;rate=16000'}]}})
  }

  /** Handle tool calls from Gemini Live and reply with tool responses. */
  handleToolCall(toolCall) {
    const calls = toolCall?.functionCalls || []
    const responses = calls.map((call) => {
      const {name, id, args = {}} = call
      const executed = this.engine.executeTool(name, args)
      if (executed.uiEvent === 'cards-drawn' && executed.snapshot?.cards) {
        this.onCards(executed.snapshot.cards)
      }
      this.onToolEvent({name, args, executed})
      this.onStatus(`Tool ${name} executed.`)
      return {
        id,
        name,
        response: {output: JSON.stringify(executed.result)}
      }
    })
    // Send tool responses back to the model so it can continue the reading.
    this.send({tool_response: {functionResponses: responses}})
    // Inject drawn-card context as text so the model has a concise summary.
    const ctx = this.engine.contextString()
    if (ctx && ctx !== 'No cards drawn yet.') {
      this.sendText(`[Drawn cards context — read these aloud to the user]: ${ctx}`)
    }
    // Also try to send a canvas snapshot of the cards UI if available.
    this.sendCardsSnapshot()
  }

  /** Send the current card grid canvas as image context (multimodal). */
  sendCardsSnapshot() {
    try {
      const canvas = this.getContextCanvas?.()
      const dataUrl = canvas?.toDataURL?.('image/jpeg', 0.72)
      const base64 = dataUrl?.split(',')[1]
      if (base64) this.send({realtime_input: {media_chunks: [{data: base64, mime_type: 'image/jpeg'}]}})
    } catch (error) {
      console.warn('Unable to send tarot card snapshot to Vertex AI Gemini Live:', error)
    }
  }

  async handleMessage(event) {
    const response = JSON.parse(event.data)
    if (response.error) {
      this.onStatus(response.error)
      return
    }
    const content = response.serverContent
    if (content?.inputTranscription?.text) this.onTranscript(`You: ${content.inputTranscription.text}`)
    if (content?.outputTranscription?.text) this.onTranscript(`Tarot: ${content.outputTranscription.text}`)
    // Tool / function calls
    if (response.toolCall) {
      this.handleToolCall(response.toolCall)
      return
    }
    if (content?.toolCall) {
      this.handleToolCall(content.toolCall)
      return
    }
    // Audio output
    const parts = content?.modelTurn?.parts || []
    for (const part of parts) {
      const data = part.inlineData?.data
      if (data) await this.playPcm24k(base64ToUint8Array(data).buffer)
    }
  }

  async playPcm24k(arrayBuffer) {
    const audioContext = this.audioContext || new AudioContext()
    this.audioContext = audioContext
    const view = new DataView(arrayBuffer)
    const samples = new Float32Array(arrayBuffer.byteLength / 2)
    for (let i = 0; i < samples.length; i += 1) samples[i] = view.getInt16(i * 2, true) / 32768
    const audioBuffer = audioContext.createBuffer(1, samples.length, 24000)
    audioBuffer.copyToChannel(samples, 0)
    const source = audioContext.createBufferSource()
    source.buffer = audioBuffer
    source.connect(audioContext.destination)
    const startAt = Math.max(audioContext.currentTime, this.outputStartedAt)
    source.start(startAt)
    this.outputStartedAt = startAt + audioBuffer.duration
  }

  async stop() {
    this.processor?.disconnect?.()
    this.micSource?.disconnect?.()
    this.mediaStream?.getTracks?.().forEach((track) => track.stop())
    if (this.websocket && this.websocket.readyState <= WebSocket.OPEN) this.websocket.close()
    this.processor = null
    this.micSource = null
    this.mediaStream = null
    this.websocket = null
  }
}

export const createTarotVoiceAgent = (options) => new TarotVoiceAgent(options)
