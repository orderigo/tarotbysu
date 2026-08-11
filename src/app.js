// app.js is the main entry point for the SLAM-tracked Magic Portal app.

import {initScenePipelineModule} from './threejs-scene-init'
import * as THREE from 'three'
import {startPagodaTour} from './babylon-pagoda-tour'
import {createClient} from '@supabase/supabase-js'
import tourPanoramaUrl from './assets/shot-panoramic-composition-living-room.jpg?url'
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
    return user ? `
      <dl class="auth-modal__profile">
        <div><dt>Email</dt><dd>${escapeHtml(profile.email || user.email || 'Unknown')}</dd></div>
        <div><dt>Role</dt><dd>${escapeHtml(profile.role || 'viewer')}</dd></div>
        <div><dt>Status</dt><dd>${escapeHtml(profile.status || 'active')}</dd></div>
        <div><dt>User ID</dt><dd>${escapeHtml(user.id)}</dd></div>
      </dl>
      <button class="auth-modal__submit" type="button" data-auth-signout>Sign out</button>
    ` : '<p class="auth-modal__hint">Login ဝင်ပြီးမှ Profile အချက်အလက်တွေကို ကြည့်နိုင်ပါတယ်။</p>'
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
    modal.innerHTML = `
      <div class="auth-modal__backdrop" data-auth-close></div>
      <section class="auth-modal__card" role="dialog" aria-modal="true" aria-labelledby="auth-modal-title">
        <button class="auth-modal__close" type="button" aria-label="Close" data-auth-close>&times;</button>
        <p class="auth-modal__eyebrow">Supabase Account</p>
        <h2 id="auth-modal-title">${mode === 'profile' ? 'Profile' : 'Account Sign in / Sign up'}</h2>
        <p class="auth-modal__status" aria-live="polite">${getSupabaseMessage()}</p>
        ${mode === 'profile' ? renderProfileDetails() : `
          <div class="auth-modal__tabs" role="tablist">
            <button type="button" data-auth-mode="login" class="${mode === 'signup' ? '' : 'is-active'}">Sign in</button>
            <button type="button" data-auth-mode="signup" class="${mode === 'signup' ? 'is-active' : ''}">Sign up</button>
          </div>
          <form class="auth-modal__form">
            <label>Email<input name="email" type="email" autocomplete="email" required></label>
            <label>Password<input name="password" type="password" autocomplete="current-password" minlength="6" required></label>
            <button class="auth-modal__submit" type="submit">${mode === 'signup' ? 'Create account' : 'Login'}</button>
          </form>
          <p class="auth-modal__hint">Login နှင့် Sign up နှစ်မျိုးလုံး Supabase Auth email/password ကို အသုံးပြုထားပါတယ်။</p>
        `}
      </section>`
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

  // Initialize 360 Generator
  const _360Generator = setup360Generator({
    getSession: () => currentSession
  });

  if (supabase) {
    supabase.auth.getSession().then(({data}) => fetchProfile(data.session))
    supabase.auth.onAuthStateChange((_event, session) => fetchProfile(session))
  }

  return {open, getSession: () => currentSession, getProfile: () => currentProfile}
}

const PORTAL_GUIDE_STOPS = [
  {
    title: 'Welcome to the portal',
    text: 'မင်္ဂလာပါ။ Portal World ထဲမှ ကြိုဆိုပါတယ်။ Choose ground point ကိုနှိပ်ပြီး မြေပြင်ပေါ်က တည်နေရာကို ရွေးပါ။ ပြီးရင် Open Portal ကိုနှိပ်ပြီး တံခါးနားကို ဖြည်းဖြည်းချဉ်းကပ်ပါ။',
  },
  {
    title: 'Inside the 360 room',
    text: 'အခု သင်ဟာ 360 portal အတွင်းမှာ ရှိနေပါပြီ။ ဖုန်းကို ဘယ်ညာလှည့်ပြီး ပတ်ဝန်းကျင်ကို ကြည့်နိုင်ပါတယ်။ ဓာတ်ပုံရိုက်ချင်ရင် Take Portal Photo ကိုနှိပ်ပါ။',
  },
  {
    title: 'Photo tip',
    text: 'ဓာတ်ပုံရိုက်ပြီးတာနဲ့ Download photo ခလုတ်ပေါ်လာပါမယ်။ အဲဒီခလုတ်ကိုနှိပ်ပြီး portal အတွင်းက ပုံကို သိမ်းနိုင်ပါတယ်။',
  },
  {
    title: 'Safety reminder',
    text: 'အသုံးပြုနေစဉ် ပတ်ဝန်းကျင်ကို သတိထားပါ။ လမ်းလျှောက်မယ်ဆိုရင် ရှေ့မှာ အတားအဆီးမရှိတာ သေချာပါစေ။',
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
    if (/next|နောက်|ဆက်/.test(normalized)) speakStop(currentStop + 1)
    else if (/photo|ဓာတ်ပုံ|download/.test(normalized)) speakStop(2)
    else if (/safe|သတိ|အန္တရာယ်/.test(normalized)) speakStop(3)
    else if (/repeat|ပြန်/.test(normalized)) speakStop(currentStop)
    else speak('Next, photo, safety, repeat ဆိုပြီး ပြောနိုင်ပါတယ်။ Portal guide က pre ထည့်သွင်းထားတဲ့ အချက်အလက်တွေနဲ့ လမ်းညွှန်ပေးပါမယ်။', 'Voice commands')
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
  const announcePhotoReady = () => speak('ဓာတ်ပုံရိုက်ပြီးပါပြီ။ Download photo ကိုနှိပ်ပြီး ပုံကို သိမ်းပါ။', 'Photo ready')

  return {start, stop, announceEntry, announcePhotoReady}
}

const buildTourGuide = ({onStatus, onTranscript} = {}) => {
  const synth = window.speechSynthesis
  const stops = [
    'မင်္ဂလာပါ။ 360 Tour Mode ထဲမှ ကြိုဆိုပါတယ်။ မျက်နှာပြင်ကို touch နဲ့ ဘယ်ညာ ဆွဲလှည့်ပြီး ကြည့်နိုင်ပါတယ်။',
    'ဖုန်း gyro ကို အသုံးပြုချင်ရင် Enable Gyro ကိုနှိပ်ပါ။ ဖုန်းကိုလှည့်တာနဲ့ မြင်ကွင်းလည်း လိုက်လှည့်ပါမယ်။',
    'ဓာတ်ပုံရိုက်ချင်ရင် Capture Camera ကိုနှိပ်ပါ။ ပြီးတာနဲ့ Download ခလုတ်ကနေ သိမ်းနိုင်ပါတယ်။',
    '8th Wall AR ကို သုံးချင်ရင် AR Mode ခလုတ်ကိုနှိပ်ပြီး portal mode ထဲဝင်နိုင်ပါတယ်။',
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
  const overlay = document.createElement('section')
  overlay.className = 'tour360'
  overlay.innerHTML = `
    <canvas class="tour360__canvas" aria-label="360 Tour Mode panorama viewer"></canvas>
    <div class="tour360__depth-frame" aria-hidden="true">
      <span class="tour360__depth-grid"></span>
      <span class="tour360__depth-orb tour360__depth-orb--near"></span>
      <span class="tour360__depth-orb tour360__depth-orb--far"></span>
    </div>
    <aside class="tour360__depth-card" aria-label="Depth experience note">
      <span>3D Depth</span>
      <strong>No glasses needed</strong>
      <small>Mouse / touch drag and gyro motion create layered mobile + desktop parallax.</small>
    </aside>
    <header class="tour360__top-header" aria-label="360 Tour Mode header">
      <a class="tour360__brand" href="#tour360-controls">Portal World</a>
      <div class="tour360__menu">
        <button class="tour360__menu-toggle" type="button" aria-expanded="false" aria-controls="tour360-menu-list">Menu Control</button>
        <div class="tour360__menu-list" id="tour360-menu-list" hidden>
          <button type="button" data-auth-open="login">Login</button>
          <button type="button" data-auth-open="profile">Profile</button>
          <button type="button">Plan</button>
          <button type="button">Partner</button>
        </div>
      </div>
    </header>
    <div class="tour360__hud tour360__hud--expanded" id="tour360-controls">
      <div class="tour360__header">
        <div>
        <p class="tour360__eyebrow">360 Tour Mode</p>
        <h1>360 Tour with natural 3D depth</h1>
        <p>Mouse / touch drag နဲ့ panorama ကို လှည့်ကြည့်နိုင်ပြီး phone gyro + parallax depth layers ကြောင့် 3D glass မလိုပဲ mobile နဲ့ desktop မှာ ပိုနက်တဲ့ experience ဖြစ်စေပါတယ်။</p>
        </div>
        <button class="tour360__toggle" type="button" aria-expanded="true">Hide</button>
      </div>
      <div class="tour360__content">
      <div class="tour360__actions">
        <button type="button" data-tour-guide>Tour Guide</button>
        <button type="button" data-tour-next>Next Guide</button>
        <button type="button" data-gyro>Enable Gyro</button>
        <button type="button" data-capture>Capture Camera</button>
        <button type="button" data-generate-360>Generate 360 Image</button>
        <button type="button" data-ar>AR Mode</button>
      </div>
      <p class="tour360__status" aria-live="polite">Drag to look around. Tap Tour Guide for Myanmar narration.</p>
      <a class="tour360__download" href="#" download="360-tour-capture.png" hidden>Download photo</a>
      </div>
    </div>
  `
  document.body.appendChild(overlay)
  document.body.classList.add('tour360-active')

  const canvas = overlay.querySelector('canvas')
  const status = overlay.querySelector('.tour360__status')
  const download = overlay.querySelector('.tour360__download')
  const hud = overlay.querySelector('.tour360__hud')
  const tourToggle = overlay.querySelector('.tour360__toggle')
  const menuToggle = overlay.querySelector('.tour360__menu-toggle')
  const menuList = overlay.querySelector('.tour360__menu-list')
  const authModal = createAuthModal({
    onAuthChange: ({session, profile}) => {
      const loginButton = overlay.querySelector('[data-auth-open="login"]')
      const profileButton = overlay.querySelector('[data-auth-open="profile"]')
      loginButton.textContent = session ? 'Account' : 'Login'
      profileButton.textContent = profile?.email ? `Profile (${profile.email})` : 'Profile'
    },
  })
  const renderer = new THREE.WebGLRenderer({canvas, antialias: true, preserveDrawingBuffer: true})
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(74, 1, 0.1, 1200)
  const texture = new THREE.TextureLoader().load(tourPanoramaUrl, () => renderer.render(scene, camera))
  texture.colorSpace = THREE.SRGBColorSpace
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(500, 128, 80), new THREE.MeshBasicMaterial({map: texture, side: THREE.BackSide}))
  scene.add(sphere)

  const depthGroup = new THREE.Group()
  const depthMaterial = new THREE.MeshBasicMaterial({color: 0x8fffc4, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false})
  const glowMaterial = new THREE.MeshBasicMaterial({color: 0x7ce0ff, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false})
  ;[
    {radius: 44, tube: 0.08, position: [0, -18, -82], scale: [1.65, 0.36, 1]},
    {radius: 70, tube: 0.06, position: [-46, -8, -150], scale: [0.42, 1.2, 1]},
    {radius: 92, tube: 0.05, position: [72, 2, -220], scale: [0.34, 1.35, 1]},
  ].forEach(({radius, tube, position, scale}, index) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 96, 8), index === 0 ? depthMaterial : glowMaterial)
    ring.position.set(...position)
    ring.scale.set(...scale)
    ring.rotation.x = Math.PI / 2
    ring.renderOrder = 2
    depthGroup.add(ring)
  })
  scene.add(depthGroup)
  window.sphere = sphere;  // Make sphere accessible for 360 generator

  let yaw = 0
  let pitch = 0
  let dragging = false
  let lastX = 0
  let lastY = 0
  let gyroEnabled = false
  let frameId
  const pointerDepth = new THREE.Vector2(0, 0)
  const setPointerDepth = (clientX = window.innerWidth / 2, clientY = window.innerHeight / 2) => {
    pointerDepth.set((clientX / window.innerWidth - 0.5) * 2, (clientY / window.innerHeight - 0.5) * -2)
  }
  const guide = buildTourGuide({
    onStatus: (text) => { status.textContent = text },
    onTranscript: (text) => { status.textContent = text },
  })
  const resize = () => {
    renderer.setSize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight, false)
    camera.aspect = renderer.domElement.width / Math.max(renderer.domElement.height, 1)
    camera.updateProjectionMatrix()
  }
  const render = () => {
    if (!gyroEnabled) camera.rotation.set(pitch, yaw, 0, 'YXZ')
    camera.position.set(pointerDepth.x * 2.8, pointerDepth.y * 1.4, Math.sin(performance.now() * 0.00045) * 0.9)
    depthGroup.rotation.y = yaw * 0.32 + pointerDepth.x * 0.03
    depthGroup.rotation.x = pitch * 0.22 - pointerDepth.y * 0.02
    renderer.render(scene, camera)
    frameId = requestAnimationFrame(render)
  }
  const onOrientation = (event) => {
    if (!gyroEnabled || event.alpha == null) return
    const beta = THREE.MathUtils.clamp(event.beta || 0, -45, 45)
    const gamma = THREE.MathUtils.clamp(event.gamma || 0, -45, 45)
    pointerDepth.set(gamma / 45, -beta / 45)
    camera.rotation.set(THREE.MathUtils.degToRad(event.beta || 0) - Math.PI / 2, THREE.MathUtils.degToRad(event.alpha || 0), -THREE.MathUtils.degToRad(event.gamma || 0), 'YXZ')
  }
  canvas.addEventListener('pointerdown', (event) => { dragging = true; lastX = event.clientX; lastY = event.clientY; setPointerDepth(event.clientX, event.clientY); canvas.setPointerCapture(event.pointerId) })
  canvas.addEventListener('pointermove', (event) => {
    if (!dragging) return
    gyroEnabled = false
    yaw -= (event.clientX - lastX) * 0.004
    pitch = Math.max(-1.35, Math.min(1.35, pitch - (event.clientY - lastY) * 0.004))
    setPointerDepth(event.clientX, event.clientY)
    lastX = event.clientX
    lastY = event.clientY
  })
  canvas.addEventListener('pointerup', () => { dragging = false })
  const setTourControlsExpanded = (expanded) => {
    hud.classList.toggle('tour360__hud--expanded', expanded)
    hud.classList.toggle('tour360__hud--collapsed', !expanded)
    tourToggle.setAttribute('aria-expanded', String(expanded))
    tourToggle.textContent = expanded ? 'Hide' : 'Controls'
  }

  tourToggle.addEventListener('click', () => {
    setTourControlsExpanded(!hud.classList.contains('tour360__hud--expanded'))
  })

  menuToggle.addEventListener('click', () => {
    const expanded = menuList.hidden
    menuList.hidden = !expanded
    menuToggle.setAttribute('aria-expanded', String(expanded))
  })

  overlay.querySelector('[data-auth-open="login"]').addEventListener('click', () => authModal.open('login'))
  overlay.querySelector('[data-auth-open="profile"]').addEventListener('click', () => authModal.open('profile'))
  overlay.querySelector('[data-tour-guide]').addEventListener('click', guide.start)
  overlay.querySelector('[data-tour-next]').addEventListener('click', guide.next)
  overlay.querySelector('[data-gyro]').addEventListener('click', async () => {
    if (typeof window.DeviceOrientationEvent?.requestPermission === 'function') await window.DeviceOrientationEvent.requestPermission()
    gyroEnabled = true
    status.textContent = 'Phone gyro depth mode is enabled. Move your phone to look around with no-glasses 3D parallax.'
  })
  overlay.querySelector('[data-capture]').addEventListener('click', () => {
    renderer.render(scene, camera)
    const previousUrl = window.__tour360PhotoObjectUrl
    if (previousUrl) URL.revokeObjectURL(previousUrl)
    canvas.toBlob((blob) => {
      if (!blob) { status.textContent = 'Capture failed. Please try again.'; return }
      const url = URL.createObjectURL(blob)
      window.__tour360PhotoObjectUrl = url
      download.href = url
      download.download = `360-tour-capture-${new Date().toISOString().replace(/[:.]/g, '-')}.png`
      download.hidden = false
      status.textContent = 'Photo captured. Auto download started for your 360 tour capture.'
      download.click()
    }, 'image/png')
  })
  overlay.querySelector('[data-ar]').addEventListener('click', () => {
    cancelAnimationFrame(frameId)
    window.removeEventListener('resize', resize)
    window.removeEventListener('deviceorientation', onOrientation)
    guide.stop()
    renderer.dispose()
    overlay.remove()
    document.body.classList.remove('tour360-active')
    startOriginalPortal()
  })
  window.addEventListener('resize', resize)
  window.addEventListener('deviceorientation', onOrientation)
  resize()
  render()
}

const buildHomePage = ({onExplore, onVRMode, onInteractiveTour}) => {
  const home = document.createElement('main')
  home.className = 'home-page home-page--redesigned'
  home.innerHTML = `
    <div class="home-shell">
      <nav class="home-nav" aria-label="Main navigation">
        <a class="home-nav__brand" href="#top" aria-label="Portal World home">Portal World</a>
        <div class="home-nav__links">
        </div>
      </nav>
      <section class="hero-card" id="top" aria-labelledby="hero-title">
        <div class="hero-card__content">
          <p class="hero-card__eyebrow">Immersive portal experience</p>
          <h1 id="hero-title">Step into portal worlds from your browser.</h1>
          <p class="hero-card__copy">Choose your mode to open the door.</p>
          <div class="hero-card__actions">
            <button class="hero-card__button" type="button" data-action="explore">Open Door (AR Mode)</button>
            <button class="hero-card__button hero-card__button--vr" type="button" data-action="vr-mode">Open Door (VR Mode)</button>
            <button class="hero-card__button hero-card__button--interactive" type="button" data-action="interactive-tour">3D Interactive</button>
          </div>
        </div>
        <div class="portal-preview" aria-hidden="true"><div class="portal-preview__ring"></div><div class="portal-preview__core"><span>AR<br>Portal</span></div><div class="portal-preview__orbit portal-preview__orbit--one"></div><div class="portal-preview__orbit portal-preview__orbit--two"></div></div>
      </section>
    </div>
  `

  const launchAr = () => {
    home.classList.add('home-page--exiting')
    window.setTimeout(() => {
      home.remove()
      onExplore()
    }, 420)
  }

  const launchVR = () => {
    home.classList.add('home-page--exiting')
    window.setTimeout(() => {
      home.remove()
      onVRMode()
    }, 420)
  }

  const launchInteractiveTour = () => {
    home.classList.add('home-page--exiting')
    window.setTimeout(() => {
      home.remove()
      onInteractiveTour()
    }, 420)
  }

  home.querySelectorAll('[data-action="explore"]').forEach((button) => button.addEventListener('click', launchAr))
  home.querySelectorAll('[data-action="vr-mode"]').forEach((button) => button.addEventListener('click', launchVR))
  home.querySelectorAll('[data-action="interactive-tour"]').forEach((button) => button.addEventListener('click', launchInteractiveTour))
  document.body.prepend(home)
}


const buildPortalOverlay = () => {
  const panel = document.createElement('section')
  panel.className = 'portal-panel portal-panel--collapsed'
  panel.innerHTML = `
    <div class="portal-panel__header">
      <span class="portal-panel__status"></span>
      <div class="portal-panel__title">
        <p class="portal-panel__eyebrow">Portal Controls</p>
        <h1>Door Portal</h1>
      </div>
      <button class="portal-panel__toggle" type="button" aria-expanded="false">Controls</button>
    </div>
    <div class="portal-panel__content">
    <div class="portal-panel__tracking">
      <p>8th Wall Ground Tracking: <strong>Stable</strong> <span>\u2014 choose a ground point</span></p>
      <button class="portal-panel__recenter" type="button">Choose ground point</button>
      <button class="portal-panel__open" type="button">Open Portal</button>
      <button class="portal-panel__capture" type="button" disabled>Take Portal Photo</button>
      <button class="portal-panel__tour" type="button">360 Tour Mode</button>
    </div>
    <div class="portal-voice" data-state="idle">
      <div>
        <p class="portal-voice__eyebrow">Portal Voice Guide</p>
        <strong class="portal-voice__status">Enter the portal to hear the preloaded guide.</strong>
      </div>
      <button class="portal-voice__toggle" type="button" disabled>Start Guide</button>
      <div class="portal-voice__transcript" aria-live="polite"></div>
    </div>
    <div class="portal-photo" hidden>
      <div>
        <p class="portal-photo__eyebrow">360 Portal Photo</p>
        <strong class="portal-photo__status">Enter the portal to take a photo with the 360 background.</strong>
      </div>
      <a class="portal-photo__download" href="#" download="portal-360-photo.png" hidden>Download photo</a>
    </div>
    <div class="gesture-instruction" aria-live="polite">
      <strong>Ground tracking point</strong>
      <span>Move your phone, tap the animated ground point position, then press Open Portal.</span>
      <meter min="0" max="1" value="1"></meter>
    </div>
    </div>
  `
  document.body.appendChild(panel)

  const tracking = panel.querySelector('.portal-panel__tracking')
  const toggleButton = panel.querySelector('.portal-panel__toggle')
  const tourButton = panel.querySelector('.portal-panel__tour')
  const recenterButton = panel.querySelector('.portal-panel__recenter')
  const openButton = panel.querySelector('.portal-panel__open')
  const captureButton = panel.querySelector('.portal-panel__capture')
  const photoPanel = panel.querySelector('.portal-photo')
  const photoStatus = panel.querySelector('.portal-photo__status')
  const photoDownload = panel.querySelector('.portal-photo__download')
  const voicePanel = panel.querySelector('.portal-voice')
  const voiceButton = panel.querySelector('.portal-voice__toggle')
  const voiceStatus = panel.querySelector('.portal-voice__status')
  const voiceTranscript = panel.querySelector('.portal-voice__transcript')
  let voiceEnabled = false
  const voiceAgent = createPortalSpeechGuide({
    onStatus: ({state, detail}) => {
      voicePanel.dataset.state = state
      voiceStatus.textContent = detail
      voiceButton.textContent = state === 'listening' || state === 'speaking' ? 'Stop Guide' : 'Start Guide'
      voiceButton.disabled = state === 'connecting' || panel.dataset.portalState !== 'inside'
    },
    onTranscript: ({speaker, text}) => {
      const line = document.createElement('p')
      const label = document.createElement('strong')
      label.textContent = `${speaker}:`
      line.append(label, ` ${text}`)
      voiceTranscript.appendChild(line)
      while (voiceTranscript.children.length > 5) voiceTranscript.firstElementChild.remove()
      voiceTranscript.scrollTop = voiceTranscript.scrollHeight
    },
  })

  const setControlsExpanded = (expanded) => {
    panel.classList.toggle('portal-panel--expanded', expanded)
    panel.classList.toggle('portal-panel--collapsed', !expanded)
    toggleButton.setAttribute('aria-expanded', String(expanded))
    toggleButton.textContent = expanded ? 'Hide' : 'Controls'
  }

  toggleButton.addEventListener('click', () => {
    setControlsExpanded(!panel.classList.contains('portal-panel--expanded'))
  })

  tourButton.addEventListener('click', () => {
    try { window.XR8?.stop?.() } catch (error) { console.warn('Unable to stop XR session before tour mode', error) }
    panel.remove()
    document.body.classList.remove('original-portal-active')
    start360TourMode()
  })

  recenterButton.addEventListener('click', () => {
    window.dispatchEvent(new CustomEvent('portal-recenter-request'))
  })

  openButton.addEventListener('click', () => {
    window.dispatchEvent(new CustomEvent('portal-open-request'))
  })

  captureButton.addEventListener('click', () => {
    captureButton.disabled = true
    photoPanel.hidden = false
    photoStatus.textContent = 'Preparing your 360 portal photo...'
    photoDownload.hidden = true
    window.dispatchEvent(new CustomEvent('portal-photo-capture-request'))
  })

  voiceButton.addEventListener('click', async () => {
    if (voiceEnabled) {
      voiceEnabled = false
      voiceAgent.stop()
      return
    }
    voiceEnabled = true
    try {
      await voiceAgent.start()
    } catch (error) {
      voiceEnabled = false
      console.error('Portal voice guide failed', error)
    }
  })

  window.addEventListener('portal-tracking-change', (event) => {
    const labels = {
      stable: 'Stable',
      recovering: 'Recovering',
      limited: 'Limited',
    }
    panel.dataset.trackingState = event.detail.state
    tracking.querySelector('strong').textContent = labels[event.detail.state]
    tracking.querySelector('span').textContent = event.detail.canEnter
      ? '\u2014 door portal is placed'
      : '\u2014 waiting for a ground point'
  })

  window.addEventListener('portal-placement-change', (event) => {
    const instruction = panel.querySelector('.gesture-instruction')
    instruction.querySelector('meter').value = event.detail.state === 'opened' ? 1 : 0.55
    instruction.querySelector('span').textContent = event.detail.message
    instruction.dataset.state = event.detail.state
  })

  window.addEventListener('portal-entry-change', (event) => {
    const status = event.detail.isInsidePortal ? 'Inside portal world' : 'Door Portal threshold'
    panel.dataset.portalState = event.detail.isInsidePortal ? 'inside' : 'outside'
    panel.querySelector('h1').textContent = status
    captureButton.disabled = !event.detail.isInsidePortal
    photoPanel.hidden = !event.detail.isInsidePortal
    if (event.detail.isInsidePortal) {
      photoStatus.textContent = 'Frame the person in the portal, then tap Take Portal Photo.'
    }
    voiceButton.disabled = !event.detail.isInsidePortal
    if (event.detail.isInsidePortal) {
      voiceStatus.textContent = 'Ready inside portal. Tap Start Guide to hear preloaded information.'
      voiceAgent.announceEntry()
    } else {
      voiceEnabled = false
      voiceAgent.stop()
      voiceStatus.textContent = 'Enter the portal to hear the preloaded guide.'
      photoDownload.hidden = true
    }
  })

  window.addEventListener('portal-photo-captured', (event) => {
    captureButton.disabled = panel.dataset.portalState !== 'inside'
    photoPanel.hidden = false
    if (event.detail?.url) {
      photoDownload.href = event.detail.url
      photoDownload.download = event.detail.filename || 'portal-360-photo.png'
      photoDownload.hidden = false
      setControlsExpanded(true)
      photoStatus.textContent = 'Photo ready. Tap Download photo to save your portal shot.'
      voiceAgent.announcePhotoReady()
      return
    }
    photoStatus.textContent = event.detail?.message || 'Photo capture failed. Please try again.'
    photoDownload.hidden = true
  })
}

const startOriginalPortal = () => {
  if (!window.XR8) {
    window.alert('AR Portal is still loading. Please try again in a moment.')
    return
  }
  buildPortalOverlay()
  document.body.classList.add('original-portal-active')

  XR8.addCameraPipelineModules([
    XR8.GlTextureRenderer.pipelineModule(),
    XR8.Threejs.pipelineModule(),
    XR8.XrController.pipelineModule(),
    LandingPage.pipelineModule(),
    XRExtras.FullWindowCanvas.pipelineModule(),
    XRExtras.Loading.pipelineModule(),
    XRExtras.RuntimeError.pipelineModule(),
    initScenePipelineModule(),
  ])

  const canvas = document.getElementById('camerafeed')
  XR8.run({canvas})
}

const startVRPortal = () => {
  if (!window.XR8) {
    window.alert('VR Portal is still loading. Please try again in a moment.')
    return
  }
  buildPortalOverlay()
  document.body.classList.add('original-portal-active')

  XR8.addCameraPipelineModules([
    XR8.GlTextureRenderer.pipelineModule(),
    XR8.Threejs.pipelineModule(),
    XR8.XrController.pipelineModule(),
    LandingPage.pipelineModule(),
    XRExtras.FullWindowCanvas.pipelineModule(),
    XRExtras.Loading.pipelineModule(),
    XRExtras.RuntimeError.pipelineModule(),
    initScenePipelineModule(),
  ])

  const canvas = document.getElementById('camerafeed')
  XR8.run({canvas, xrMode: 'VR'})
  
  // Auto-trigger portal open in VR mode
  window.setTimeout(() => {
    window.dispatchEvent(new CustomEvent('portal-open-request'))
    // Auto-enter portal after opening
    window.setTimeout(() => {
      const event = new CustomEvent('portal-entry-change', {
        detail: {isInsidePortal: true}
      })
      window.dispatchEvent(event)
    }, 1000)
  }, 500)
}

const initializeApp = () => {
  start360TourMode()
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initializeApp, {once: true})
} else {
  initializeApp()
}
