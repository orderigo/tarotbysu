/**
 * Tarot engine — deck state, shuffle, draw, spread modes, and tool-call
 * execution used by the Gemini Live function-calling flow.
 */

import {FULL_DECK} from './cards.js'

export const SPREADS = {
  single: {
    name: 'Daily Single Card',
    nameMy: 'နေ့စဉ် တစ်မွှာ',
    count: 1,
    positions: ['ယနေ့ အကြံဉာဏ်']
  },
  three: {
    name: 'Past / Present / Future',
    nameMy: 'Past / Present / Future',
    count: 3,
    positions: ['Past — အတိတ်', 'Present — ပစ္စုပ္ပန်', 'Future — အနာဂတ်']
  },
  yesno: {
    name: 'Yes / No Quick Reading',
    nameMy: 'ဟုတ် / မဟုတ် မေးခွန်း',
    count: 1,
    positions: ['အဖြေ']
  },
  love: {
    name: 'Love & Relationship (3-card)',
    nameMy: 'အချစ်ရေး (၃ မွှာ)',
    count: 3,
    positions: ['သင် — You', 'အချစ် — Partner', 'ဆက်ဆံရေး — Relationship']
  }
}

const clampCount = (count, spread) => {
  const max = spread ? spread.count : 10
  const n = Math.max(1, Math.min(Number(count) || (spread ? spread.count : 1), max))
  return n
}

export class TarotEngine {
  constructor() {
    this.deck = [...FULL_DECK]
    this.drawnPile = []
    this.currentSpread = null
    this.focus = null
    this.history = []
  }

  /** Fisher–Yates shuffle of the full deck; resets drawn pile. */
  shuffle() {
    this.deck = [...FULL_DECK]
    for (let i = this.deck.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[this.deck[i], this.deck[j]] = [this.deck[j], this.deck[i]]
    }
    this.drawnPile = []
    return {deckCount: this.deck.length}
  }

  /** Resolve a spread key with a fallback to single. */
  resolveSpread(spreadKey) {
    return SPREADS[spreadKey] || SPREADS.single
  }

  /** Draw N cards for a spread; each card is upright or reversed (50/50). */
  draw(count = 1, spreadKey = null) {
    const spread = this.resolveSpread(spreadKey)
    this.currentSpread = spread
    const n = clampCount(count, spread)
    if (this.deck.length === 0) this.shuffle()
    const drawn = []
    for (let i = 0; i < n && this.deck.length > 0; i += 1) {
      const card = this.deck.shift()
      const reversed = Math.random() < 0.5
      const position = spread.positions[i] || `Card ${i + 1}`
      const entry = {
        ...card,
        reversed,
        position,
        orientation: reversed ? 'reversed' : 'upright',
        meaning: reversed ? card.reversed : card.upright
      }
      drawn.push(entry)
      this.drawnPile.push(entry)
    }
    const snapshot = {
      spread: {key: Object.keys(SPREADS).find((k) => SPREADS[k] === spread), ...spread},
      focus: this.focus,
      cards: drawn.map((c) => ({
        name: c.en,
        nameMy: c.my,
        arcana: c.arcana,
        suit: c.suit || null,
        position: c.position,
        orientation: c.orientation,
        meaning: c.meaning
      }))
    }
    this.history.push({type: 'draw', at: new Date().toISOString(), ...snapshot})
    return snapshot
  }

  /** Set the reading focus (love, career, money, general, yes/no). */
  setFocus(topic) {
    this.focus = topic || null
    return {focus: this.focus}
  }

  /** Reset everything to a fresh deck. */
  reset() {
    this.deck = [...FULL_DECK]
    this.drawnPile = []
    this.currentSpread = null
    this.focus = null
    return {ok: true}
  }

  /** Build a compact context string for the system prompt / tool response. */
  contextString() {
    const last = this.history[this.history.length - 1]
    if (!last || last.type !== 'draw') return 'No cards drawn yet.'
    const lines = last.cards.map(
      (c) => `- ${c.position}: ${c.name} (${c.nameMy}) — ${c.orientation}: ${c.meaning}`
    )
    return [
      `Spread: ${last.spread.nameMy}`,
      this.focus ? `Focus: ${this.focus}` : null,
      ...lines
    ].filter(Boolean).join('\n')
  }

  /**
   * Dispatch a Gemini Live tool call.
   * @param {string} name - tool name
   * @param {object} args - tool args
   * @returns {{result: object, snapshot?: object, uiEvent?: string}}
   */
  executeTool(name, args = {}) {
    switch (name) {
      case 'draw_tarot_cards': {
        const snapshot = this.draw(args.count, args.spread)
        return {result: snapshot, snapshot, uiEvent: 'cards-drawn'}
      }
      case 'reshuffle_deck': {
        this.shuffle()
        return {result: {reshuffled: true, deckCount: this.deck.length}, uiEvent: 'reshuffled'}
      }
      case 'set_reading_focus': {
        const result = this.setFocus(args.topic)
        return {result, uiEvent: 'focus-set'}
      }
      default:
        return {result: {error: `Unknown tool: ${name}`}}
    }
  }
}

export const createTarotEngine = () => new TarotEngine()
