/**
 * Tarot app entry — wires the TarotVoiceAgent (Gemini Live) to the UI overlay.
 *
 * Voice flow:
 *  - Mic button toggles the Gemini Live session.
 *  - User speaks → Gemini calls draw_tarot_cards tool → engine draws → UI flips.
 *  - Drawn card context (text + canvas snapshot) is sent back to Gemini for the
 *    multimodal reading; the user hears the narration and can barge in.
 *
 * Manual buttons (shuffle / draw) also work without voice for testing.
 */

import {createTarotVoiceAgent} from './TarotVoiceAgent.js'
import {buildTarotUI} from './tarotUI.js'
import {createTarotEngine} from './engine.js'

const VERTEX_LIVE_PROXY_URL = import.meta.env.VITE_VERTEX_LIVE_PROXY_URL
const VERTEX_PROJECT_ID = import.meta.env.VITE_VERTEX_PROJECT_ID
const VERTEX_LOCATION = import.meta.env.VITE_VERTEX_LOCATION || 'us-central1'
const GEMINI_LIVE_MODEL = import.meta.env.VITE_GEMINI_LIVE_MODEL || 'gemini-live-2.5-flash-native-audio'

const engine = createTarotEngine()
let voiceActive = false

const ui = buildTarotUI({
  onVoiceToggle: toggleVoice,
  onModeSelect: (spread) => { ui.setStatus(`Spread: ${spread}`) },
  onShuffle: () => {
    engine.shuffle()
    ui.renderCards([])
    ui.setStatus('ဒေက် ပြန်မွှေပြီးပါပြီ။')
  },
  onDraw: (spread) => {
    const snap = engine.draw(null, spread)
    ui.renderCards(snap.cards)
    ui.setStatus(`${snap.spread.nameMy} — ${snap.cards.length} မွှာ လှန်ပြီးပါပြီ။`)
  }
})

const voiceAgent = createTarotVoiceAgent({
  vertexProxyUrl: VERTEX_LIVE_PROXY_URL,
  vertexProjectId: VERTEX_PROJECT_ID,
  vertexLocation: VERTEX_LOCATION,
  model: GEMINI_LIVE_MODEL,
  onStatus: (text) => { ui.setStatus(text); ui.showPanel(true) },
  onTranscript: (text) => { ui.setTranscript(text); ui.showPanel(true) },
  onCards: (cards) => ui.renderCards(cards),
  onToolEvent: ({name, executed}) => {
    if (name === 'draw_tarot_cards' && executed.snapshot?.cards) {
      ui.renderCards(executed.snapshot.cards)
    }
  }
})
// Expose the snapshot canvas to the agent for multimodal context.
voiceAgent.getContextCanvas = () => ui.snapshotCanvas

async function toggleVoice() {
  if (voiceActive) {
    await voiceAgent.stop()
    voiceActive = false
    ui.setVoiceActive(false)
    return
  }
  try {
    await voiceAgent.start()
    voiceActive = true
    ui.setVoiceActive(true)
    ui.showPanel(true)
  } catch (error) {
    ui.setStatus(error.message || 'Tarot Voice Agent စတင်၍မရပါ။')
    ui.showPanel(true)
    voiceActive = false
    ui.setVoiceActive(false)
  }
}

console.log('Portal Tarot loaded. Model:', GEMINI_LIVE_MODEL, '| Proxy:', VERTEX_LIVE_PROXY_URL ? 'configured' : 'MISSING')
