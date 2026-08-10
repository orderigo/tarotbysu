// app.js is the main entry point for the SLAM-tracked Magic Portal app.

import {initScenePipelineModule} from './threejs-scene-init'
import * as THREE from 'three'
import {startPagodaTour} from './babylon-pagoda-tour'
import {createClient} from '@supabase/supabase-js'
import tourPanoramaUrl from './assets/shot-panoramic-composition-living-room.jpg?url'
// ✅ NEW: Import 360 generator setup
import { setup360Generator } from './integrations/setup360Generator.js'

window.THREE = THREE

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY
const supabase = SUPABASE_URL && SUPABASE_ANON_KEY ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null

const getSupabaseMessage = () => supabase
  ? ''
  : 'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your Vite environment.'

const escapeHtml = (value = '') => String(value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#039;')

const createAuthModal = ({onAuthChange} = {}) => {
  let modal
  let currentSession = null
  let currentProfile = null

  const fetchProfile = async (session = currentSession) => {
    currentSession = session
    currentProfile = null
    if (!supabase || !session?.user) return null
    const {data, error} = await supabase
      .from('profiles')
      .select('email, role, status, created_at')
      .eq('id', session.user.id)
      .maybeSingle()
    if (error) console.warn('Unable to load Supabase profile', error)
    currentProfile = data || {email: session.user.email, role: 'viewer', status: 'active'}
    onAuthChange?.({session: currentSession, profile: currentProfile})
    return currentProfile
  }

  const renderProfileDetails = () => {
    const profile = currentProfile || {}
    const user = currentSession?.user
    return user ? `\n      <dl class="auth-modal__profile">\n        <div><dt>Email</dt><dd>${escapeHtml(profile.email || user.email || 'Unknown')}</dd></div>\n        <div><dt>Role</dt><dd>${escapeHtml(profile.role || 'viewer')}</dd></div>\n        <div><dt>Status</dt><dd>${escapeHtml(profile.status || 'active')}</dd></div>\n        <div><dt>User ID</dt><dd>${escapeHtml(user.id)}</dd></div>\n      </dl>\n      <button class="auth-modal__submit" type="button" data-auth-signout>Sign out</button>\n    ` : '<p class="auth-modal__hint">Login \u101d\u1004\u103a\u1039\u1002\u101c\u102c\u1015\u102b\u104b Portal World \u1011\u1032\u1019\u103e \u1000\u103c\u102d\u102f\u1006\u102d\u102f\u1015\u102b\u1010\u101a\u103a\u104b Choose ground point \u1000\u102d\u102f\u1014\u103e\u102d\u1015\u103a\u1015\u103c\u102e\u1038 \u1019\u103c\u1004\u103a\u1000\u103d\u1004\u103a\u1038\u101c\u100a\u1037\u103a\u1014\u1031\u102c\u1000\u103a\u1010\u103d\u1031\u1014\u1032\u1037 Open Portal \u1000\u102d\u102f\u1014\u103e\u102d\u1015\u103a\u1015\u103c\u102e\u1038 \u1010\u1036\u1001\u102b\u1038\u1014\u102c\u1038\u1000\u102d\u102f \u1016\u103c\u100a\u103a\u1038\u1016\u103c\u100a\u103a\u1038\u1001\u103b\u1009\u103a\u1038\u1000\u1015\u103a\u1015\u102b\u104b</p>'
  }

  const open = async (mode = 'login') => {
    if (supabase && !currentSession) {
      const {data} = await supabase.auth.getSession()
      currentSession = data.session
      if (currentSession) await fetchProfile(currentSession)
    }
    modal?.remove()
    modal = document.createElement('div')
    modal.className = 'auth-modal'
    modal.innerHTML = `\n      <div class="auth-modal__backdrop" data-auth-close></div>\n      <section class="auth-modal__card" role="dialog" aria-modal="true" aria-labelledby="auth-modal-title">\n        <button class="auth-modal__close" type="button" aria-label="Close" data-auth-close>&times;</button>\n        <p class="auth-modal__eyebrow">Supabase Account</p>\n        <h2 id="auth-modal-title">${mode === 'profile' ? 'Profile' : 'Account Sign in / Sign up'}</h2>\n        <p class="auth-modal__status" aria-live="polite">${getSupabaseMessage()}</p>\n        ${mode === 'profile' ? renderProfileDetails() : `\n          <div class="auth-modal__tabs" role="tablist">\n            <button type="button" data-auth-mode="login" class="${mode === 'signup' ? '' : 'is-active'}">Sign in</button>\n            <button type="button" data-auth-mode="signup" class="${mode === 'signup' ? 'is-active' : ''}">Sign up</button>\n          </div>\n          <form class="auth-modal__form">\n            <label>Email<input name="email" type="email" autocomplete="email" required></label>\n            <label>Password<input name="password" type="password" autocomplete="current-password" minlength="6" required></label>\n            <button class="auth-modal__submit" type="submit">${mode === 'signup' ? 'Create account' : 'Login'}</button>\n          </form>\n          <p class="auth-modal__hint">Login \u1014\u103e\u1004\u1037\u103a\u1019\u103b Sign up \u1014\u103e\u1005\u103a\u1019\u103b\u102d\u102f\u1038\u101c\u1000\u103a\u1019\u101a\u103a\u104b Supabase Auth email/password \u1000\u102d\u102f \u1021\u101e\u102f\u1036\u1038\u1015\u103c\u102f\u1011\u102c\u1038\u1015\u102b\u1010\u101a\u103a\u104b</p>\n        `}\n      </section>`
    document.body.appendChild(modal)
    let authMode = mode === 'signup' ? 'signup' : 'login'
    const status = modal.querySelector('.auth-modal__status')
    modal.querySelectorAll('[data-auth-close]').forEach((el) => el.addEventListener('click', () => modal.remove()))
    modal.querySelectorAll('[data-auth-mode]').forEach((button) => button.addEventListener('click', () => {
      authMode = button.dataset.authMode
      modal.querySelectorAll('[data-auth-mode]').forEach((item) => item.classList.toggle('is-active', item === button))
      modal.querySelector('.auth-modal__submit').textContent = authMode === 'signup' ? 'Create account' : 'Login'
    }))
    modal.querySelector('.auth-modal__form')?.addEventListener('submit', async (event) => {
      event.preventDefault()
      if (!supabase) { status.textContent = getSupabaseMessage(); return }
      const form = new FormData(event.currentTarget)
      status.textContent = authMode === 'signup' ? 'Creating account...' : 'Signing in...'
      const credentials = {email: form.get('email'), password: form.get('password')}
      const {data, error} = authMode === 'signup'
        ? await supabase.auth.signUp(credentials)
        : await supabase.auth.signInWithPassword(credentials)
      if (error) { status.textContent = error.message; return }
      currentSession = data.session
      await fetchProfile(data.session)
      status.textContent = authMode === 'signup' && !data.session ? 'Account created. Check your email to confirm signup.' : 'Logged in successfully.'
    })
    modal.querySelector('[data-auth-signout]')?.addEventListener('click', async () => {
      if (supabase) await supabase.auth.signOut()
      currentSession = null
      currentProfile = null
      onAuthChange?.({session: null, profile: null})
      modal.remove()
    })
  }

  if (supabase) {
    supabase.auth.getSession().then(({data}) => fetchProfile(data.session))
    supabase.auth.onAuthStateChange((_event, session) => fetchProfile(session))
  }

  return {open, getSession: () => currentSession, getProfile: () => currentProfile}
}

const PORTAL_GUIDE_STOPS = [
  {
    title: 'Welcome to the portal',
    text: '\u1019\u1004\u103a\u1039\u1002\u101c\u102c\u1015\u102b\u104b Portal World \u1011\u1032\u1019\u103e \u1000\u103c\u102d\u102f\u1006\u102d\u102f\u1015\u102b\u1010\u101a\u103a\u104b Choose ground point \u1000\u102d\u102f\u1014\u103e\u102d\u1015\u103a\u1015\u103c\u102e\u1038 \u1019\u103c\u1004\u103a\u1000\u103d\u1004\u103a\u1038\u101c\u100a\u1037\u103a\u1014\u1031\u102c\u1000\u102d\u102f \u101b\u103d\u1031\u1038\u1015\u102b\u104b Open Portal \u1000\u102d\u102f\u1014\u103e\u102d\u1015\u103a\u1015\u103c\u102e\u1038 \u1010\u1036\u1001\u102b\u1038\u1014\u102c\u1038\u1000\u102d\u102f \u1016\u103c\u100a\u103a\u1038\u1016\u103c\u100a\u103a\u1038\u1001\u103b\u1009\u103a\u1038\u1000\u1015\u103a\u1015\u102b\u104b',
  },
  {
    title: 'Inside the 360 room',
    text: '\u1021\u1001\u102f \u101e\u1004\u103a\u101f\u102c 360 portal \u1021\u1010\u103d\u1004\u103a\u1038\u1019\u103e\u102c \u101b\u103e\u102d\u1014\u1031\u1015\u102b\u1015\u103c\u102e\u104b \u1016\u102f\u1014\u103a\u1038\u1000\u102d\u102f \u1018\u101a\u103a\u100a\u102c\u101c\u103e\u100a\u1037\u103a\u1015\u103c\u102e\u1038\u1000\u103b\u1004\u103a\u1000\u102d\u102f \u1000\u103c\u100a\u1037\u103a\u1014\u102d\u102f\u1004\u103a\u1015\u102b\u1010\u101a\u103a\u104b \u1013\u102c\u1010\u103a\u1015\u102f\u1036\u101b\u102d\u102f\u1000\u103a\u1001\u103b\u1004\u103a\u101b\u1004\u103a Take Portal Photo \u1000\u102d\u102f\u1014\u103e\u102d\u1015\u103a\u1015\u103c\u102e\u1038',
  },
  {
    title: 'Photo tip',
    text: '\u1013\u102c\u1010\u103a\u1015\u102f\u1036\u101b\u102d\u102f\u1000\u103a\u1015\u103c\u102e\u1038\u1010\u102c\u1014\u1032\u1037 Download photo \u1001\u101c\u102f\u1010\u103a\u1000\u1014\u1031 \u101e\u102d\u1019\u103a\u1038\u1014\u102d\u102f\u1004\u103a\u1015\u102b\u1010\u101a\u103a\u104b portal \u1021\u1010\u103d\u1004\u103a\u1038\u1000 \u1015\u102f\u1036\u1000\u102d\u102f \u101e\u102d\u1019\u103a\u1038\u1014\u102d\u102f\u1004\u103a\u1015\u102b\u1010\u101a\u103a\u104b',
  },
  {
    title: 'Safety reminder',
    text: '\u1021\u101e\u102f\u1036\u1038\u1015\u103c\u102f\u1014\u1031\u1005\u1009\u103a \u1015\u1010\u103a\u101d\u1014\u103a\u1038\u1000\u103b\u1004\u103a\u1000\u102d\u102f \u101e\u1010\u102d\u1011\u102c\u1038\u1015\u102b\u104b \u101c\u1019\u103a\u1038\u101c\u103b\u103e\u1031\u102c\u1000\u103a\u1019\u101a\u103a\u1006\u102d\u102f\u101b\u1004\u103a \u101b\u103e\u1031\u1037\u1019\u103e\u102c \u1021\u1010\u102c\u1038\u1021\u1006\u102e\u1038\u1019\u101b\u103e\u102d\u1010\u102c \u101e\u1031\u1001\u103b\u102c\u1015\u102b\u1005\u1031\u104b',
  },
]

const createPortalSpeechGuide = ({onStatus, onTranscript} = {}) => {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
  const synth = window.speechSynthesis
  let recognition
  let listening = false
  let currentStop = 0

  const setStatus = (state, detail = '') => onStatus?.({state, detail})
  const addTranscript = (speaker, text) => onTranscript?.({speaker, text})
  const getVoices = () => synth?.getVoices?.() || []
  const pickVoice = () => getVoices().find((voice) => /thiha|nilar/i.test(voice.name)) ||
    getVoices().find((voice) => /microsoft.*(thiha|nilar)|myanmar|burmese|my-mm|my/i.test(`${voice.name} ${voice.lang}`)) ||
    getVoices().find((voice) => voice.lang?.startsWith('en')) || null

  const speak = (text, title = 'Portal Guide') => {
    if (!synth) {
      setStatus('error', 'This browser does not support speech synthesis.')
      return
    }
    synth.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.voice = pickVoice()
    utterance.lang = utterance.voice?.lang || 'my-MM'
    utterance.rate = 0.92
    utterance.pitch = 1
    utterance.onstart = () => setStatus(listening ? 'listening' : 'speaking', `${title} is speaking.`)
    utterance.onend = () => setStatus(listening ? 'listening' : 'ready', listening ? 'Listening for guide commands.' : 'Guide is ready.')
    synth.speak(utterance)
    addTranscript('Guide', text)
  }

  const speakStop = (index) => {
    currentStop = (index + PORTAL_GUIDE_STOPS.length) % PORTAL_GUIDE_STOPS.length
    const stop = PORTAL_GUIDE_STOPS[currentStop]
    speak(stop.text, stop.title)
  }

  const handleCommand = (text = '') => {
    const normalized = text.toLowerCase()
    addTranscript('You', text)
    if (/next|\u1014\u1031\u102c\u1000\u103a|\u1006\u1000\u103a/.test(normalized)) speakStop(currentStop + 1)
    else if (/photo|\u1013\u102c\u1010\u103a\u1015\u102f\u1036|download/.test(normalized)) speakStop(2)
    else if (/safe|\u101e\u1010\u102d|\u1021\u1014\u1039\u1010\u101b\u102c\u101a\u103a/.test(normalized)) speakStop(3)
    else if (/repeat|\u1015\u103c\u1014\u103a/.test(normalized)) speakStop(currentStop)
    else speak('Next, photo, safety, repeat \u1006\u102d\u102f\u1015\u103c\u102e\u1038 \u1015\u103c\u1031\u102c\u1014\u102d\u102f\u1004\u103a\u1015\u102b\u1010\u101a\u103a\u104b Portal guide \u1000 pre \u1011\u100a\u1037\u103a\u101e\u103d\u1004\u103a\u1038\u1011\u102c\u1038\u1010\u1032\u1037 \u1021\u1001\u103b\u1000\u103a\u1021\u101c\u1000\u103a\u1010\u103d\u1031\u1014\u1032\u1037 \u101c\u1019\u103a\u1038\u100a\u103d\u103e\u1014\u103a\u1015\u1031\u1038\u1015\u102b\u1019\u101a\u103a\u104b', 'Voice commands')
  }

  const start = async () => {
    if (listening) return
    if (!synth) throw new Error('This browser does not support speech synthesis.')
    listening = true
    speakStop(0)
    if (!SpeechRecognition) {
      setStatus('ready', 'Speech output is ready. Voice commands are not supported in this browser.')
      return
    }
    recognition = new SpeechRecognition()
    recognition.lang = 'my-MM'
    recognition.continuous = true
    recognition.interimResults = false
    recognition.onresult = (event) => {
      const result = event.results[event.results.length - 1]
      handleCommand(result?.[0]?.transcript || '')
    }
    recognition.onerror = () => setStatus('ready', 'Guide speech is available. Microphone commands are unavailable right now.')
    recognition.onend = () => { if (listening) recognition.start() }
    recognition.start()
  }

  const stop = () => {
    listening = false
    recognition?.stop()
    synth?.cancel()
    setStatus('idle', 'Portal guide is off.')
  }

  const announceEntry = () => speakStop(1)
  const announcePhotoReady = () => speak('\u1013\u102c\u1010\u103a\u1015\u102f\u1036\u101b\u102d\u102f\u1000\u103a\u1015\u103c\u102e\u1038\u1015\u102b\u1015\u103c\u102e\u104b Download photo \u1000\u102d\u102f\u1014\u103e\u102d\u1015\u103a\u1015\u103c\u102e\u1038 \u1015\u102f\u1036\u1000\u102d\u102f \u101e\u102d\u1019\u103a\u1038\u1014\u102d\u102f\u1004\u103a\u1015\u102b\u1010\u101a\u103a\u104b', 'Photo ready')

  return {start, stop, announceEntry, announcePhotoReady}
}

const buildTourGuide = ({onStatus, onTranscript} = {}) => {
  const synth = window.speechSynthesis
  const stops = [
    '\u1019\u1004\u103a\u1039\u1002\u101c\u102c\u1015\u102b\u104b 360 Tour Mode \u1011\u1032\u1019\u103e \u1000\u103c\u102d\u102f\u1006\u102d\u102f\u1015\u102b\u1010\u101a\u103a\u104b \u1019\u103b\u1000\u103a\u1014\u103e\u102c\u1015\u103c\u1004\u103a\u1000\u102d\u102f touch \u1014\u1032\u1037 \u1018\u101a\u103a\u100a\u102c \u1006\u103d\u1032\u101c\u103e\u100a\u1037\u103a\u1015\u103c\u102e\u1038 \u1000\u103c\u100a\u1037\u103a\u1014\u102d\u102f\u1004\u103a\u1015\u102b\u1010\u101a\u103a\u104b',
    '\u1016\u102f\u1014\u103a\u1038 gyro \u1000\u102d\u102f \u1021\u101e\u102f\u1036\u1038\u1001\u103b\u1004\u103a\u101b\u1004\u103a Enable Gyro \u1000\u102d\u102f\u1014\u103e\u102d\u1015\u103a\u1015\u102b\u104b \u1016\u102f\u1014\u103a\u1038\u1000\u102d\u102f\u101c\u103e\u100a\u1037\u103a\u1010\u102c\u1014\u1032\u1037 \u1019\u103c\u1004\u103a\u1000\u103d\u1004\u103a\u1038\u101c\u100a\u103a\u1038 \u101c\u102d\u102f\u1000\u103a\u101c\u103e\u100a\u1037\u103a\u1015\u102b\u1019\u101a\u103a\u104b',
    '\u1013\u102c\u1010\u103a\u1015\u102f\u1036\u101b\u102d\u102f\u1000\u103a\u1001\u103b\u1004\u103a\u101b\u1004\u103a Capture Camera \u1000\u102d\u102f\u1014\u103e\u102d\u1015\u103a\u1015\u102b\u104b \u1015\u103c\u102e\u1038\u1010\u102c\u1014\u1032\u1037 Download \u1001\u101c\u102f\u1010\u103a\u1000\u1014\u1031 \u101e\u102d\u1019\u103a\u1038\u1014\u102d\u102f\u1004\u103a\u1015\u102b\u1010\u101a\u103a\u104b',
    '8th Wall AR \u1000\u102d\u102f \u101e\u102f\u1036\u1038\u1001\u103b\u1004\u103a\u101b\u1004\u103a AR Mode \u1001\u101c\u102f\u1010\u103a\u1000\u102d\u102f\u1014\u103e\u102d\u1015\u103a\u1015\u103c\u102e\u1038 portal mode \u1011\u1032\u101d\u1004\u103a\u1014\u102d\u102f\u1004\u103a\u1015\u102b\u1010\u101a\u103a\u104b',
  ]
  let index = 0
  const voices = () => synth?.getVoices?.() || []
  const voice = () => voices().find((item) => /thiha|nilar/i.test(item.name)) ||
    voices().find((item) => /myanmar|burmese|my-mm|my/i.test(`${item.name} ${item.lang}`)) ||
    voices().find((item) => item.lang?.startsWith('en')) || null
  const speak = (text = stops[index]) => {
    if (!synth) {
      onStatus?.('Speech synthesis is not supported in this browser.')
      return
    }
    synth.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.voice = voice()
    utterance.lang = utterance.voice?.lang || 'my-MM'
    utterance.rate = 0.92
    utterance.onstart = () => onStatus?.('Tour Guide is speaking with Myanmar voice preference: Thiha or Nilar.')
    utterance.onend = () => onStatus?.('Tour Guide is ready.')
    synth.speak(utterance)
    onTranscript?.(text)
  }
  return {
    start: () => speak(stops[index]),
    next: () => {
      index = (index + 1) % stops.length
      speak(stops[index])
    },
    stop: () => {
      synth?.cancel()
      onStatus?.('Tour Guide is off.')
    },
  }
}

const start360TourMode = () => {
