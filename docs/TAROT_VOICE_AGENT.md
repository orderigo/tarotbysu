# Tarot Reading Voice Agent — Implementation Plan

Virtual Tarot reading web app driven by **Google Vertex AI Gemini Live (Native Audio)**.
Users speak in Burmese/English to shuffle and draw virtual cards, the AI looks at
the drawn cards (image context) and reads them aloud, and barge-in lets the user
interrupt with follow-up questions. Physical cards are not required.

This plan reuses the **Web Voice Agent architecture** already in this repo
(`src/services/geminiLiveVoiceAgent.js` + `supabase/functions/vertex-gemini-live`)
and adds a Tarot-specific layer on top.

---

## 1. Vision & Core Experience

1. **Voice-driven shuffle & draw** — user says "ကတ် ၃ မွှာ လှန်ပေးပါ", Gemini Live calls a
   `draw_tarot_cards` tool, the app picks random cards and animates card flips.
2. **Multimodal reading** — the drawn card images + names + positions are sent as
   state context to Gemini Live, which narrates the meaning in natural Burmese audio.
3. **Barge-in dialogue** — Gemini Live native audio supports interruption; the user
   can cut in mid-reading with follow-up questions and the agent answers from the
   drawn cards context.

No physical cards, no card purchase — a phone is enough.

---

## 2. Architecture

```
[Browser Tarot App]
   │  (1) mic audio 16kHz PCM  ──────────────────────┐
   │  (2) Gemini Live tool call: draw_tarot_cards     │
   │       → TarotEngine picks cards, UI flips cards  │
   │  (3) drawn card images + state sent as context   │
   ▼                                                   │
[Supabase Edge Function: vertex-gemini-live] ◄────────┘
   │  bridges browser ⇄ Vertex AI (OAuth server-side)
   ▼
[Google Vertex AI Gemini Live (Native Audio)]
   │  function calling + 24kHz PCM audio out
   ▼
[User hears the reading + sees cards]
```

Reuse:
- `supabase/functions/vertex-gemini-live/index.ts` — unchanged, already bridges
  `setup` / `realtime_input` / `client_content` and forwards Vertex responses.
- Audio pipeline (16kHz PCM in, 24kHz PCM out) from
  `src/services/geminiLiveVoiceAgent.js`.

New:
- `src/tarot/cards.js` — full 78-card deck (Major + Minor Arcana) with Burmese names.
- `src/tarot/engine.js` — shuffle, draw, spread modes, tool-call execution.
- `src/tarot/TarotVoiceAgent.js` — Gemini Live agent with tool declarations +
  tarot system instruction + card-context injection.
- `src/tarot/tarotApp.js` — UI overlay + canvas-style card grid wiring.
- `src/tarot/tarot.css` — tarot UI styling.

---

## 3. Gemini Live Tool / Function Calling

Gemini Live supports `tools` declarations in the `setup` message. The agent
declares:

- `draw_tarot_cards({count, spread})` — draw N cards for a spread. Returns the
  drawn card list (name, arcana, upright/reversed, position meaning) to the model.
- `reshuffle_deck()` — reshuffle and reset the deck.
- `get_reading_focus({topic})` — set reading focus (love, career, yes/no).

Flow:
1. User speaks → audio streamed as `realtime_input.media_chunks`.
2. Gemini Live decides to call `draw_tarot_cards` → emits a `toolCall` response.
3. Browser executes the tool via `TarotEngine`, updates UI, and sends a
   `toolResponse` message back to Gemini Live.
4. Gemini Live then narrates the reading using the tool response + card images
   sent as `realtime_input` image chunks.

> Note: Gemini Live Native Audio function-calling sends the function call as a
> `serverContent.toolCall` envelope. The browser must reply with a
> `toolResponse` envelope before the model continues. The tarot context (card
> names/positions) is also embedded in the tool response so the model can read
> without needing to re-query the deck.

---

## 4. Phases

### Phase 1 — MVP (this implementation)

- [x] Full 78-card deck with Burmese names + meanings (Major Arcana detailed,
      Minor Arcana summarized by suit/number).
- [x] Tarot engine: shuffle, draw, upright/reversed, spread modes
      (single / three-card / yes-no).
- [x] `TarotVoiceAgent` extending the Web Voice Agent pattern:
      - Burmese-default tarot reader system instruction.
      - `tools` declaration for `draw_tarot_cards`, `reshuffle_deck`,
        `get_reading_focus`.
      - Tool-call dispatch to `TarotEngine`.
      - Tool-response + drawn-card image context injection.
- [x] Tarot UI overlay: mode selector, card grid with CSS 3D flip animation,
      status + transcript panel, voice mic button.
- [x] Standalone entry: `tarot.html` + `src/tarot/tarotApp.js`.
- [x] `.env.example` + `package.json` scripts.

Phase 1 is **self-contained and runs in the browser** — no new backend. It reuses
the existing Vertex proxy Edge Function. Card images are rendered as CSS
SVG-based placeholders (no external image assets needed), so the multimodal
context sent to Gemini is a canvas snapshot of the drawn cards.

### Phase 2 — UX depth (later)

- Rich SVG card art per card (78 illustrations) for stronger multimodal reading.
- Barge-in UX tuning (interruption sensitivity, partial-reading resume).
- Conversation history persistence (Supabase) per user.
- Reading focus chips ("အချစ်ရေး", "အလုပ်", "ငွေကြေး").

### Phase 3 — Monetization & growth (later)

- Pay-per-session token wallet (KBZPay/WavePay) via Supabase Edge Function.
- Daily free 1-card draw + premium 3/5-card deep readings.
- Tarot remedy / crystal store e-commerce integration.
- Push reminder for daily horoscope.

---

## 5. Environment

Reuses the existing Vertex proxy env (no new secrets for Phase 1):

```env
VITE_VERTEX_LIVE_PROXY_URL=https://<project-ref>.supabase.co/functions/v1/vertex-gemini-live
VITE_VERTEX_PROJECT_ID=your-google-cloud-project-id
VITE_VERTEX_LOCATION=us-central1
VITE_GEMINI_LIVE_MODEL=gemini-live-2.5-flash-native-audio
```

Run locally:

```bash
npm run tarot        # vite serve with tarot.html entry
npm run tarot:build  # production build
```

Open `http://localhost:5173/tarot.html`.

---

## 6. Why this approach

- **Reuses proven infra** — the Vertex proxy already handles OAuth, WebSocket
  upgrade, and 24kHz PCM playback. No new backend for Phase 1.
- **No physical cards** — virtual deck + function calling gives a natural
  shuffle/draw UX driven purely by voice.
- **Multimodal** — drawn cards are sent as image context so the model "sees" the
  spread, matching the existing 360-tour canvas-snapshot pattern.
- **Barge-in native** — Gemini Live Native Audio interrupts on the user's voice
  automatically; no extra logic needed.
