const DEFAULT_MODEL = 'gemini-live-2.5-flash-native-audio'
const DEFAULT_LOCATION = 'us-central1'

const normalizeLiveModel = (model = DEFAULT_MODEL) => (
  model?.includes('native-audio-preview') ? DEFAULT_MODEL : model
)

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

export class GeminiLiveVoiceAgent {
  constructor({vertexProxyUrl, vertexProjectId, vertexLocation = DEFAULT_LOCATION, model = DEFAULT_MODEL, getContext = () => ({}), onStatus = () => {}, onTranscript = () => {}} = {}) {
    this.vertexProxyUrl = vertexProxyUrl
    this.vertexProjectId = vertexProjectId
    this.vertexLocation = vertexLocation
    this.model = normalizeLiveModel(model)
    this.getContext = getContext
    this.onStatus = onStatus
    this.onTranscript = onTranscript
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
    if (!this.vertexProxyUrl) throw new Error('Add VITE_VERTEX_LIVE_PROXY_URL to enable Vertex AI Gemini Live Voice Agent Mode. The proxy must authenticate to Vertex AI with Google Cloud IAM server-side.')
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
      this.onStatus(`Vertex AI Voice Agent disconnected${reason}.`)
    }
    this.mediaStream = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true, autoGainControl: true}})
    this.audioContext = new AudioContext()
    this.micSource = this.audioContext.createMediaStreamSource(this.mediaStream)
    this.processor = this.audioContext.createScriptProcessor(4096, 1, 1)
    this.processor.onaudioprocess = (event) => this.sendAudio(event.inputBuffer.getChannelData(0))
    this.micSource.connect(this.processor)
    this.processor.connect(this.audioContext.destination)
    this.onStatus('Connecting to Vertex AI Gemini Live Native Audio...')
  }

  configureSession() {
    const context = this.getContext()
    this.send({setup: {
      model: buildVertexModelName({projectId: this.vertexProjectId, location: this.vertexLocation, model: this.model}),
      generation_config: {
        response_modalities: ['AUDIO']
      },
      system_instruction: {parts: [{text: `You are Portal World's real-time 360 tour voice agent running through Google Cloud Vertex AI Gemini Live. Speak concise Myanmar/Burmese by default, with natural short answers. Analyze the current 360 panorama image/frame and this generated location prompt before answering. If the visitor asks follow-up questions, answer from the panorama and prompt context. Current location prompt: ${context.locationPrompt || 'Default 360 tour panorama'}. Current panorama URL: ${context.imageUrl || 'embedded default panorama'}.`}]}
    }})
    this.onStatus('Vertex AI Voice Agent is live. Ask about the current panorama.')
    this.sendContextSnapshot()
  }

  async sendContextSnapshot() {
    const {canvas, locationPrompt, imageUrl} = this.getContext()
    if (locationPrompt || imageUrl) this.sendText(`Analyze this 360 tour context briefly first, then wait for my voice questions. Location prompt: ${locationPrompt || 'unknown'}. Panorama URL: ${imageUrl || 'embedded/default'}.`)
    try {
      const dataUrl = canvas?.toDataURL?.('image/jpeg', 0.72)
      const base64 = dataUrl?.split(',')[1]
      if (base64) this.send({realtime_input: {media_chunks: [{data: base64, mime_type: 'image/jpeg'}]}})
    } catch (error) {
      console.warn('Unable to send tour canvas snapshot to Vertex AI Gemini Live:', error)
    }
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

  async handleMessage(event) {
    const response = JSON.parse(event.data)
    if (response.error) {
      this.onStatus(response.error)
      return
    }
    const content = response.serverContent
    if (content?.inputTranscription?.text) this.onTranscript(`You: ${content.inputTranscription.text}`)
    if (content?.outputTranscription?.text) this.onTranscript(`Gemini: ${content.outputTranscription.text}`)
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

export const createGeminiLiveVoiceAgent = (options) => new GeminiLiveVoiceAgent(options)
