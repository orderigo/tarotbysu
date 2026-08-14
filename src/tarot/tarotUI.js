/**
 * Tarot UI overlay — builds the DOM structure, card grid with 3D flip
 * animation, mode selector, status + transcript panel, and the mic button.
 *
 * Renders an SVG card back/front so no external image assets are required.
 * The card grid canvas is exposed to the voice agent for multimodal snapshots.
 */

import {SPREADS} from './engine.js'

const CARD_SVG = (card) => {
  const isReversed = card.orientation === 'reversed'
  const accent = card.arcana === 'major' ? '#f5c542' : '#7fb3ff'
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="220" height="340" viewBox="0 0 220 340">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#1a1430"/>
      <stop offset="1" stop-color="#0b0818"/>
    </linearGradient>
  </defs>
  <rect width="220" height="340" rx="14" fill="url(#g)" stroke="${accent}" stroke-width="3"/>
  <text x="110" y="40" text-anchor="middle" font-family="serif" font-size="16" fill="${accent}">${card.arcana === 'major' ? 'MAJOR' : (card.suitEn || '').toUpperCase()}</text>
  <text x="110" y="180" text-anchor="middle" font-family="serif" font-size="22" fill="#fff">${card.nameMy}</text>
  <text x="110" y="214" text-anchor="middle" font-family="serif" font-size="13" fill="#c9b8ff">${card.name}</text>
  <text x="110" y="300" text-anchor="middle" font-family="sans-serif" font-size="12" fill="${isReversed ? '#ff9b9b' : '#9bffb0'}">${isReversed ? 'Reversed' : 'Upright'}</text>
</svg>`
}

const CARD_BACK_SVG = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="220" height="340" viewBox="0 0 220 340">
  <defs>
    <pattern id="p" width="40" height="40" patternUnits="userSpaceOnUse">
      <path d="M20 0 L40 20 L20 40 L0 20 Z" fill="none" stroke="#3a2f5a" stroke-width="1.5"/>
    </pattern>
  </defs>
  <rect width="220" height="340" rx="14" fill="#120a24"/>
  <rect width="220" height="340" rx="14" fill="url(#p)"/>
  <circle cx="110" cy="170" r="46" fill="none" stroke="#f5c542" stroke-width="2.5"/>
  <text x="110" y="178" text-anchor="middle" font-family="serif" font-size="26" fill="#f5c542">★</text>
</svg>`

export const buildTarotUI = ({onVoiceToggle, onModeSelect, onShuffle, onDraw}) => {
  const overlay = document.createElement('div')
  overlay.className = 'tarot-overlay'
  overlay.innerHTML = `
    <header class="tarot-header">
      <div class="tarot-brand">
        <span class="tarot-brand__star">★</span>
        <div>
          <h1>Portal Tarot</h1>
          <p>အသံဖြင့် ဗေဒင်မေးမြန်းရန်</p>
        </div>
      </div>
      <div class="tarot-modes" role="tablist">
        ${Object.entries(SPREADS).map(([key, spread]) => `
          <button type="button" class="tarot-mode" data-spread="${key}" role="tab">
            <span class="tarot-mode__name">${spread.nameMy}</span>
          </button>
        `).join('')}
      </div>
    </header>

    <section class="tarot-stage">
      <div class="tarot-cards" data-tarot-cards aria-live="polite">
        <p class="tarot-empty">ဖုန်းမိုက်ခလုတ်ကိုနှိပ်ပြီး "ကတ် ၃ မွှာ လှန်ပေးပါ" ဟု ပြောကြည့်ပါ။</p>
      </div>
      <canvas class="tarot-snapshot" data-tarot-snapshot width="440" height="340"></canvas>
    </section>

    <footer class="tarot-footer">
      <button type="button" class="tarot-action" data-tarot-shuffle>🔀 ပြန်မွှေရန်</button>
      <button type="button" class="tarot-mic" data-tarot-voice aria-pressed="false">🎙️ အသံဖြင့် မေးရန်</button>
      <button type="button" class="tarot-action" data-tarot-draw>🃏 ကတ်လှန်ရန်</button>
    </footer>

    <section class="tarot-panel" data-tarot-panel hidden>
      <p class="tarot-panel__status" data-tarot-status></p>
      <p class="tarot-panel__transcript" data-tarot-transcript></p>
    </section>
  `
  document.body.appendChild(overlay)

  const cardsEl = overlay.querySelector('[data-tarot-cards]')
  const statusEl = overlay.querySelector('[data-tarot-status]')
  const transcriptEl = overlay.querySelector('[data-tarot-transcript]')
  const panelEl = overlay.querySelector('[data-tarot-panel]')
  const voiceBtn = overlay.querySelector('[data-tarot-voice]')
  const snapshotCanvas = overlay.querySelector('[data-tarot-snapshot]')

  let selectedSpread = 'three'

  overlay.querySelectorAll('[data-spread]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedSpread = btn.dataset.spread
      overlay.querySelectorAll('[data-spread]').forEach((b) => b.classList.toggle('is-active', b === btn))
      onModeSelect?.(selectedSpread)
    })
  })
  // Default active
  overlay.querySelector('[data-spread="three"]').classList.add('is-active')

  voiceBtn.addEventListener('click', () => onVoiceToggle?.())
  overlay.querySelector('[data-tarot-shuffle]').addEventListener('click', () => onShuffle?.())
  overlay.querySelector('[data-tarot-draw]').addEventListener('click', () => onDraw?.(selectedSpread))

  const setStatus = (text) => { statusEl.textContent = text }
  const setTranscript = (text) => { transcriptEl.textContent = text }
  const showPanel = (show) => { panelEl.hidden = !show }

  /** Render drawn cards with flip animation. */
  const renderCards = (cards) => {
    if (!cards || cards.length === 0) {
      cardsEl.innerHTML = '<p class="tarot-empty">ကတ်မရွေးရသေးပါ။ အသံဖြင့် ခိုင်းကြည့်ပါ။</p>'
      return
    }
    cardsEl.innerHTML = cards.map((card, i) => `
      <div class="tarot-card" style="animation-delay:${i * 220}ms" data-card-index="${i}">
        <div class="tarot-card__inner">
          <div class="tarot-card__face tarot-card__back"><img alt="card back" src="data:image/svg+xml;utf8,${encodeURIComponent(CARD_BACK_SVG)}"/></div>
          <div class="tarot-card__face tarot-card__front"><img alt="${card.name}" src="data:image/svg+xml;utf8,${encodeURIComponent(CARD_SVG(card))}"/></div>
        </div>
        <p class="tarot-card__pos">${card.position || ''}</p>
      </div>
    `).join('')
    // Trigger flip shortly after mount
    requestAnimationFrame(() => {
      overlay.querySelectorAll('.tarot-card').forEach((el) => el.classList.add('is-flipped'))
    })
    drawSnapshot(cards)
  }

  /** Paint the card grid onto the snapshot canvas for multimodal context. */
  const drawSnapshot = (cards) => {
    const ctx = snapshotCanvas.getContext('2d')
    ctx.clearRect(0, 0, snapshotCanvas.width, snapshotCanvas.height)
    ctx.fillStyle = '#0b0818'
    ctx.fillRect(0, 0, snapshotCanvas.width, snapshotCanvas.height)
    ctx.fillStyle = '#f5c542'
    ctx.font = '14px serif'
    cards.slice(0, 4).forEach((card, i) => {
      ctx.fillText(`${card.position}: ${card.name} (${card.orientation})`, 12, 28 + i * 26)
    })
  }

  const setVoiceActive = (active) => {
    voiceBtn.setAttribute('aria-pressed', String(active))
    voiceBtn.textContent = active ? '⏹️ ရပ်ရန်' : '🎙️ အသံဖြင့် မေးရန်'
    voiceBtn.classList.toggle('is-active', active)
  }

  return {
    element: overlay,
    snapshotCanvas,
    cardsEl,
    selectedSpread: () => selectedSpread,
    renderCards,
    setStatus,
    setTranscript,
    showPanel,
    setVoiceActive
  }
}
