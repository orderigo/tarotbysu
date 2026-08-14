// app.js is the main entry point for the SLAM-tracked Magic Portal app.

import {initScenePipelineModule} from './threejs-scene-init'
import * as THREE from 'three'
import {startPagodaTour} from './babylon-pagoda-tour'
import {createClient} from '@supabase/supabase-js'
import tourPanoramaUrl from './assets/shot-panoramic-composition-living-room.jpg?url'
import defaultObjectUrl from './assets/pagoda.glb?url'
import { setup360Generator } from './integrations/setup360Generator.js'
import { getLayeredPanoramaFromResult } from './utils/layeredPanorama.js'
import { PLYLoader } from 'three/addons/loaders/PLYLoader.js'
import { saveCapturedImage, generateTravelPhotoFromImages, generate3DModelFromImage } from './services/360ImageService.js'
import { createProfileModal, addProfileStyles } from './components/Profile.js'
import { createGeminiLiveVoiceAgent } from './services/geminiLiveVoiceAgent.js'
import {
  loadDefaultPanoramas,
  loadUserPanoramas,
  uploadCustomPanorama,
  normalizePublicPanoramaUrl,
  PANO_DEFAULT_LIMIT,
} from './services/panoramaCatalog.js'

window.THREE = THREE


const hasPlyFaces = (geometry) => Boolean(geometry.index)

const normalizePlyGeometry = (geometry) => {
  geometry.computeBoundingBox()
  const center = new THREE.Vector3()
  geometry.boundingBox?.getCenter(center)
  geometry.translate(-center.x, -center.y, -center.z)
  geometry.rotateX(-Math.PI / 2)
  geometry.computeBoundingSphere()
  return geometry
}

const createPlyViewerObject = (geometry, {pointSize = 0.012, fallbackColor = 0x8fffc4} = {}) => {
  const hasVertexColors = Boolean(geometry.getAttribute('color'))
  if (hasPlyFaces(geometry)) {
    if (!geometry.getAttribute('normal')) geometry.computeVertexNormals()
    const material = new THREE.MeshStandardMaterial({
      vertexColors: hasVertexColors,
      color: hasVertexColors ? 0xffffff : fallbackColor,
      roughness: 0.72,
      metalness: 0.02,
      side: THREE.DoubleSide
    })
    const mesh = new THREE.Mesh(geometry, material)
    mesh.userData.renderMode = hasVertexColors ? 'vertex-colored mesh' : 'mesh'
    return mesh
  }

  const material = new THREE.PointsMaterial({
    size: pointSize,
    vertexColors: hasVertexColors,
    color: hasVertexColors ? 0xffffff : fallbackColor,
    transparent: true,
    opacity: 0.96,
    sizeAttenuation: true
  })
  const points = new THREE.Points(geometry, material)
  points.userData.renderMode = hasVertexColors ? 'vertex-colored point cloud' : 'point cloud'
  return points
}

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY
const ADMIN_EMAIL = 'shweaung4u@gmail.com'
const VERTEX_LIVE_PROXY_URL = import.meta.env.VITE_VERTEX_LIVE_PROXY_URL
const VERTEX_PROJECT_ID = import.meta.env.VITE_VERTEX_PROJECT_ID
const VERTEX_LOCATION = import.meta.env.VITE_VERTEX_LOCATION || 'us-central1'
const GEMINI_LIVE_MODEL = import.meta.env.VITE_GEMINI_LIVE_MODEL || 'gemini-live-2.5-flash-native-audio'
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
        <p class="auth-modal__eyebrow">Portal Account</p>
        <h2 id="auth-modal-title">${mode === 'profile' ? 'Profile' : 'Welcome back'}</h2>
        <p class="auth-modal__lead">${mode === 'profile' ? 'Your Portal World account details.' : 'Sign in to save generated 360 locations and reuse them from Profile.'}</p>
        <p class="auth-modal__status" aria-live="polite">${getSupabaseMessage()}</p>
        ${mode === 'profile' ? renderProfileDetails() : `
          <div class="auth-modal__tabs" role="tablist">
            <button type="button" data-auth-mode="login" class="${mode === 'signup' ? '' : 'is-active'}">Sign in</button>
            <button type="button" data-auth-mode="signup" class="${mode === 'signup' ? 'is-active' : ''}">Sign up</button>
          </div>
          <form class="auth-modal__form">
            <label>Email<input name="email" type="email" inputmode="email" autocomplete="email" placeholder="you@example.com" required></label>
            <label>Password<input name="password" type="password" autocomplete="current-password" minlength="6" placeholder="At least 6 characters" required></label>
            <button class="auth-modal__submit" type="submit">${mode === 'signup' ? 'Create account' : 'Sign in'}</button>
          </form>
          <p class="auth-modal__hint" data-auth-hint>${mode === 'signup' ? 'Account အသစ်ဖွင့်ပြီး Generated Locations တွေကို သိမ်းထားနိုင်ပါတယ်။' : 'Login ဝင်ပြီး Generate ထားတဲ့ 360 locations တွေကို Profile မှာ ပြန်သုံးနိုင်ပါတယ်။'}</p>
        `}
      </section>`
    document.body.appendChild(modal)
    let authMode = mode === 'signup' ? 'signup' : 'login'
    const status = modal.querySelector('.auth-modal__status')
    modal.querySelectorAll('[data-auth-close]').forEach((el) => el.addEventListener('click', () => modal.remove()))
    modal.querySelectorAll('[data-auth-mode]').forEach((button) => button.addEventListener('click', () => {
      authMode = button.dataset.authMode
      modal.querySelectorAll('[data-auth-mode]').forEach((item) => item.classList.toggle('is-active', item === button))
      modal.querySelector('.auth-modal__submit').textContent = authMode === 'signup' ? 'Create account' : 'Sign in'
      modal.querySelector('[name="password"]').autocomplete = authMode === 'signup' ? 'new-password' : 'current-password'
      modal.querySelector('[data-auth-hint]').textContent = authMode === 'signup' ? 'Account အသစ်ဖွင့်ပြီး Generated Locations တွေကို သိမ်းထားနိုင်ပါတယ်။' : 'Login ဝင်ပြီး Generate ထားတဲ့ 360 locations တွေကို Profile မှာ ပြန်သုံးနိုင်ပါတယ်။'
    }))
    modal.querySelector('.auth-modal__form')?.addEventListener('submit', async (event) => {
      event.preventDefault()
      if (!supabase) { status.textContent = getSupabaseMessage(); return }
      const formEl = event.currentTarget
      const submit = formEl.querySelector('.auth-modal__submit')
      const form = new FormData(formEl)
      submit.disabled = true
      status.textContent = authMode === 'signup' ? 'Creating account...' : 'Signing in...'
      const credentials = {email: String(form.get('email') || '').trim(), password: form.get('password')}
      const {data, error} = authMode === 'signup'
        ? await supabase.auth.signUp(credentials)
        : await supabase.auth.signInWithPassword(credentials)
      if (error) {
        status.textContent = error.message
        submit.disabled = false
        return
      }
      currentSession = data.session
      await fetchProfile(data.session)
      status.textContent = authMode === 'signup' && !data.session ? 'Account created. Check your email to confirm signup.' : 'Logged in successfully.'
      submit.disabled = false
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


const DEFAULT_AR_OBJECTS = [
  {
    id: 'cultural-pagoda',
    name: 'Cultural Pagoda Decor',
    category: 'Cultural',
    url: defaultObjectUrl,
    scale: 0.55,
    previewImageUrl: '',
    description: 'Myanmar cultural 3D object for room decoration.',
  },
  {
    id: 'furniture-table',
    name: 'Minimal Coffee Table',
    category: 'Furniture',
    url: '',
    scale: 0.7,
    primitive: 'table',
    previewImageUrl: '',
    description: 'Lightweight furniture placeholder when no GLB is uploaded.',
    affiliateUrl: '',
  },
]

const getStoredArObjects = () => {
  try {
    const parsed = JSON.parse(window.localStorage?.getItem('portal-ar-objects') || '[]')
    return Array.isArray(parsed) ? parsed.filter((item) => item?.name) : []
  } catch (error) {
    console.warn('Unable to read saved AR objects', error)
    return []
  }
}

const normalizeArObject = (item = {}) => ({
  id: String(item.id || item.object_id || `object-${Date.now()}`),
  name: item.name || 'Untitled furniture',
  category: item.category || 'Furniture',
  url: item.url || item.model_url || '',
  previewImageUrl: item.previewImageUrl || item.preview_image_url || item.preview_image || '',
  scale: Number(item.scale) || 0.65,
  primitive: item.primitive || (item.model_url || item.url ? undefined : 'furniture'),
  description: item.description || 'Affiliate furniture for AR placement.',
  affiliateUrl: item.affiliateUrl || item.affiliate_url || '',
})

const PLACEHOLDER_OBJECT_SVG = 'data:image/svg+xml;utf8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#13294b"/><stop offset="1" stop-color="#2a1d6b"/></linearGradient></defs><rect width="240" height="240" fill="url(#g)"/><g fill="none" stroke="#7ce0ff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M120 64 L176 96 L176 144 L120 176 L64 144 L64 96 Z"/><path d="M120 64 L120 176 M64 96 L176 144 M176 96 L64 144" opacity="0.55"/><path d="M120 96 L152 112 L120 128 L88 112 Z" fill="#8fffc4" fill-opacity="0.16"/></g></svg>'
)

const getObjectCardImage = (item) => item?.previewImageUrl
  || (item?.url && /\.(glb|gltf)(\?|#|$)/i.test(item.url) ? '' : item.url)
  || PLACEHOLDER_OBJECT_SVG

const getArObjectCatalog = () => [...DEFAULT_AR_OBJECTS, ...getStoredArObjects().map(normalizeArObject)]

const loadRemoteArObjects = async () => {
  if (!supabase) return getArObjectCatalog()
  const {data, error} = await supabase
    .from('ar_objects')
    .select('id, name, category, model_url, preview_image_url, affiliate_url, scale, description')
    .order('created_at', {ascending: false})
  if (error) {
    console.warn('Unable to load Supabase ar_objects', error)
    return getArObjectCatalog()
  }
  const remoteObjects = (data || []).map(normalizeArObject)
  const localObjects = getStoredArObjects().map(normalizeArObject)
  const merged = [...DEFAULT_AR_OBJECTS, ...remoteObjects, ...localObjects]
  window.dispatchEvent(new CustomEvent('ar-object-catalog-change', {detail: {objects: merged}}))
  return merged
}

const saveArObject = (object) => {
  const saved = getStoredArObjects().filter((item) => item.id !== object.id)
  saved.push(object)
  window.localStorage?.setItem('portal-ar-objects', JSON.stringify(saved))
}

const dispatchArObjectCatalog = () => {
  window.dispatchEvent(new CustomEvent('ar-object-catalog-change', {detail: {objects: getArObjectCatalog()}}))
}

const createArObjectAdminPanel = ({onObjectsChange} = {}) => {
  let modal
  const renderCard = (item) => {
    const image = getObjectCardImage(item)
    const safeName = escapeHtml(item.name)
    const safeCategory = escapeHtml(item.category || 'Decor')
    const safeId = escapeHtml(item.id)
    const assetTag = item.url ? 'GLB/GLTF' : escapeHtml(item.primitive || 'Primitive')
    const affiliate = item.affiliateUrl
      ? `<a href="${escapeHtml(item.affiliateUrl)}" target="_blank" rel="noopener noreferrer">Buy link</a>`
      : '<span class="admin-card__none">\u2014</span>'
    return `
      <article class="admin-card" data-admin-object-id="${safeId}">
        <span class="admin-card__media">
          <img src="${escapeHtml(image)}" alt="${safeName} preview" loading="lazy" onerror="this.src='${PLACEHOLDER_OBJECT_SVG}'">
          <span class="admin-card__badge">${escapeHtml(assetTag)}</span>
        </span>
        <span class="admin-card__body">
          <span class="admin-card__category">${safeCategory}</span>
          <span class="admin-card__name">${safeName}</span>
          <span class="admin-card__desc">${escapeHtml(item.description || '')}</span>
          <span class="admin-card__affiliate">${affiliate}</span>
        </span>
      </article>`
  }
  const renderCards = () => getArObjectCatalog().map(renderCard).join('')

  const open = () => {
    modal?.remove()
    modal = document.createElement('section')
    modal.className = 'admin-panel'
    modal.innerHTML = `
      <div class="admin-panel__dialog" role="dialog" aria-modal="true" aria-labelledby="ar-admin-title">
        <button class="admin-panel__close" type="button" data-admin-close>&times;</button>
        <p class="admin-panel__note">Admin panel</p>
        <h2 id="ar-admin-title">AR Object Library</h2>
        <p class="admin-panel__status">Only ${ADMIN_EMAIL} can manage this library. Add a 3D object (GLB/GLTF), an image preview, and an affiliate buy link for 8th Wall SLAM ground placement.</p>
        <form class="admin-login-form" data-ar-object-form>
          <label>Object name<input name="name" required placeholder="Burmese Chair / Pagoda Statue"></label>
          <label>Category<input name="category" placeholder="Furniture, Cultural, Decor"></label>
          <label>3D Object (GLB/GLTF) URL<input name="url" type="url" placeholder="https://.../model.glb"></label>
          <label class="admin-form__preview">Image preview URL<input name="previewImageUrl" type="url" placeholder="https://.../preview.jpg"><span class="admin-form__preview-hint">Card thumbnail shown to users before placement.</span></label>
          <label>Affiliate Buy Link<input name="affiliateUrl" type="url" placeholder="https://partner-store.example/product"></label>
          <label>Scale<input name="scale" type="number" min="0.05" step="0.05" value="0.5"></label>
          <button type="submit">Add object</button>
        </form>
        <div class="admin-panel__toolbar"><button type="button" data-admin-refresh>Refresh Object Selector</button></div>
        <div class="admin-card-grid" data-admin-object-grid>${renderCards()}</div>
      </div>`
    document.body.appendChild(modal)
    modal.querySelectorAll('[data-admin-close]').forEach((button) => button.addEventListener('click', () => modal.remove()))
    modal.querySelector('[data-admin-refresh]').addEventListener('click', () => { dispatchArObjectCatalog(); onObjectsChange?.(getArObjectCatalog()) })
    modal.querySelector('[data-ar-object-form]').addEventListener('submit', async (event) => {
      event.preventDefault()
      const form = new FormData(event.currentTarget)
      const previewImageUrl = (form.get('previewImageUrl') || '').trim()
      const object = {
        id: `admin-${Date.now()}`,
        name: form.get('name'),
        category: form.get('category') || 'Decor',
        url: form.get('url') || '',
        previewImageUrl,
        scale: Number(form.get('scale')) || 0.5,
        primitive: form.get('url') ? undefined : 'furniture',
        description: 'Admin-added affiliate AR furniture',
        affiliateUrl: form.get('affiliateUrl') || '',
      }
      saveArObject(object)
      if (supabase) {
        await supabase.from('ar_objects').insert({name: object.name, category: object.category, model_url: object.url, preview_image_url: previewImageUrl, affiliate_url: object.affiliateUrl, scale: object.scale, description: object.description}).then(({error}) => {
          if (error) console.warn('Supabase ar_objects insert skipped/failed', error)
        })
      }
      modal.querySelector('[data-admin-object-grid]').innerHTML = renderCards()
      event.currentTarget.reset()
      dispatchArObjectCatalog()
      onObjectsChange?.(getArObjectCatalog())
    })
  }
  return {open}
}

const renderArObjectCard = (item) => {
  const image = getObjectCardImage(item)
  const safeName = escapeHtml(item.name)
  const safeCategory = escapeHtml(item.category || 'Decor')
  const safeDesc = escapeHtml(item.description || '')
  const safeId = escapeHtml(item.id)
  const hasAffiliate = Boolean(item.affiliateUrl)
  const assetTag = item.url ? '3D' : escapeHtml(item.primitive || 'Primitive')
  return `
    <button class="ar-object-card" type="button" data-ar-object-id="${safeId}" role="option" aria-selected="false" tabindex="0">
      <span class="ar-object-card__media">
        <img src="${escapeHtml(image)}" alt="${safeName} preview" loading="lazy" onerror="this.src='${PLACEHOLDER_OBJECT_SVG}'">
        <span class="ar-object-card__badge">${assetTag}</span>
      </span>
      <span class="ar-object-card__body">
        <span class="ar-object-card__category">${safeCategory}</span>
        <span class="ar-object-card__name">${safeName}</span>
        ${safeDesc ? `<span class="ar-object-card__desc">${safeDesc}</span>` : ''}
      </span>
      <span class="ar-object-card__footer">
        ${hasAffiliate ? '<span class="ar-object-card__buy">Buy link</span>' : '<span class="ar-object-card__buy ar-object-card__buy--none">No link</span>'}
        <span class="ar-object-card__cta">Select</span>
      </span>
    </button>`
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
    '8th Wall AR ကို သုံးချင်ရင် AR Mode ခလုတ်ကိုနှိပ်ပြီး room ထဲမှာ cultural 3D object / furniture တွေကို ground ပေါ် နေရာချကြည့်နိုင်ပါတယ်။',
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
    <header class="tour360__top-header" aria-label="360 Tour Mode header">
      <a class="tour360__brand" href="#tour360-controls">Portal World</a>
      <div class="tour360__menu">
        <button class="tour360__menu-toggle" type="button" aria-expanded="false" aria-controls="tour360-menu-list">Menu Control</button>
        <div class="tour360__menu-list" id="tour360-menu-list" hidden>
          <button type="button" data-auth-open="login">Sign in</button>
          <button type="button" data-auth-open="signup">Sign up</button>
          <button type="button" data-auth-open="profile">Profile</button>
          <button type="button" data-auth-logout hidden>Logout</button>
          <button type="button">Plan</button>
          <button type="button">Partner</button>
        </div>
      </div>
    </header>
    <div class="tour360__hud tour360__hud--expanded" id="tour360-controls">
      <div class="tour360__header">
        <div>
        <p class="tour360__eyebrow">360 Tour Mode</p>
        <h1>360 Tour Panorama</h1>
        <p>Mouse / touch drag နဲ့ panorama ကို လှည့်ကြည့်နိုင်ပြီး phone gyro ကိုလည်း enable လုပ်ကာ ဖုန်းလှည့်သလို မြင်ကွင်းကို သဘာဝကျကျ ထိန်းချုပ်နိုင်ပါတယ်။</p>
        </div>
        <button class="tour360__toggle" type="button" aria-expanded="true">Hide</button>
      </div>
      <div class="tour360__content">
      <div class="tour360__actions">
        <button type="button" data-tour-guide>Tour Guide</button>
        <button type="button" data-tour-next>Next Guide</button>
        <button class="tour360__voice-agent" type="button" data-voice-agent aria-pressed="false">AI Voice Agent</button>
        <button type="button" data-gyro>Enable Gyro</button>
        <button type="button" data-capture>Capture Camera</button>
        <button class="tour360__generate-primary" type="button" data-generate-360>Generate 360 Image</button>
        <button class="tour360__ar-primary" type="button" data-ar>AR Object Placement</button>
      </div>
      <p class="tour360__status" aria-live="polite">Drag to look around. Tap Tour Guide for Myanmar narration.</p>
      <div class="tour360__agent-panel" data-voice-agent-panel hidden>
        <div><span class="tour360__agent-pulse"></span><strong>Vertex AI Gemini Live</strong></div>
        <p data-voice-agent-transcript>Real-time panorama analysis and follow-up Q&A will appear here.</p>
      </div>
      <a class="tour360__download" href="#" download="360-tour-capture.png" hidden>Download photo</a>
      <section class="pano-section" aria-labelledby="pano-default-title">
        <div class="pano-section__header">
          <div>
            <p class="pano-section__eyebrow">Default Pano</p>
            <h2 id="pano-default-title">Curated 360 Panoramas</h2>
          </div>
          <button class="pano-section__upload-toggle" type="button" data-pano-upload-toggle>Pano Upload Mode</button>
        </div>
        <div class="pano-grid" data-pano-default-grid role="list" aria-label="Default 360 panoramas">
          <p class="pano-grid__hint">Loading default panoramas…</p>
        </div>
        <div class="pano-upload" data-pano-upload-panel hidden>
          <p class="pano-upload__lead">Upload a custom 360 panorama. A transaction time keeps your panorama ordered (e.g. "1885", "Rainy season 1900").</p>
          <form class="pano-upload__form" data-pano-upload-form>
            <label class="pano-upload__file">
              <span>Panorama image (2:1 equirectangular)</span>
              <input type="file" name="file" accept="image/*" required>
            </label>
            <label>Name<input type="text" name="name" placeholder="Custom Yangon skyline"></label>
            <label>Transaction time<input type="text" name="transactionTime" placeholder="1885"></label>
            <label>Description<textarea name="description" rows="2" placeholder="Optional scene notes"></textarea></label>
            <button type="submit" class="pano-upload__submit">Upload Panorama</button>
          </form>
          <div class="pano-grid pano-grid--uploads" data-pano-user-grid role="list" aria-label="Your uploaded panoramas"></div>
        </div>
      </section>
      </div>
    </div>
  `
  document.body.appendChild(overlay)
  document.body.classList.add('tour360-active')

  const canvas = overlay.querySelector('canvas')
  const status = overlay.querySelector('.tour360__status')
  const download = overlay.querySelector('.tour360__download')
  let lastCapturedImageData = null
  let lastCapturedObjectUrl = null
  let activePanoramaContext = {imageUrl: tourPanoramaUrl, locationPrompt: 'Default 360 room panorama'}
  const hud = overlay.querySelector('.tour360__hud')
  const tourToggle = overlay.querySelector('.tour360__toggle')
  const menuToggle = overlay.querySelector('.tour360__menu-toggle')
  const menuList = overlay.querySelector('.tour360__menu-list')
  addProfileStyles()
  const updateAuthMenu = ({session, profile} = {}) => {
    const loginButton = overlay.querySelector('[data-auth-open="login"]')
    const signupButton = overlay.querySelector('[data-auth-open="signup"]')
    const profileButton = overlay.querySelector('[data-auth-open="profile"]')
    const logoutButton = overlay.querySelector('[data-auth-logout]')
    const isSignedIn = Boolean(session?.user)
    if (loginButton) loginButton.hidden = isSignedIn
    if (signupButton) signupButton.hidden = isSignedIn
    if (logoutButton) logoutButton.hidden = !isSignedIn
    if (profileButton) profileButton.textContent = profile?.email || session?.user?.email ? `Profile (${profile?.email || session.user.email})` : 'Profile'
  }
  const authModal = createAuthModal({
    onAuthChange: updateAuthMenu,
  })
  const profileModal = createProfileModal({
    userId: () => authModal.getSession()?.user?.id,
    onGenerateNew: () => overlay.querySelector('[data-generate-360]')?.click(),
    onSelectLocation: ({imageUrl, layeredPanorama}) => {
      if (imageUrl) applyLayeredPanorama({imageUrl, layeredPanorama, savedLocation: {location_name: 'Profile saved capture'}})
      status.textContent = 'Loaded saved Profile capture.'
    },
  })
  const renderer = new THREE.WebGLRenderer({canvas, antialias: true, preserveDrawingBuffer: true})
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(74, 1, 0.1, 1200)
  const textureLoader = new THREE.TextureLoader()
  const texture = textureLoader.load(
    tourPanoramaUrl,
    () => renderer.render(scene, camera),
    undefined,
    (error) => {
      console.error('360 Tour panorama texture failed to load', error)
      status.textContent = 'Panorama image could not load. Check the asset URL or network connection.'
    }
  )
  texture.colorSpace = THREE.SRGBColorSpace
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(500, 128, 80), new THREE.MeshBasicMaterial({map: texture, side: THREE.BackSide}))
  scene.add(sphere)

  const layeredPanoramaGroup = new THREE.Group()
  scene.add(layeredPanoramaGroup)

  const tripoWorldGroup = new THREE.Group()
  tripoWorldGroup.name = 'TripoSplat 3D World'
  scene.add(tripoWorldGroup)

  const clearLayeredPanorama = () => {
    layeredPanoramaGroup.children.forEach((child) => {
      if (child.material?.map) {
        child.material.map.dispose()
        child.material.map = null
      }
      if (child.material) {
        child.material.dispose()
        child.material = null
      }
      if (child.geometry) {
        child.geometry.dispose()
        child.geometry = null
      }
    })
    layeredPanoramaGroup.clear()
  }

  const clearTripoWorld = () => {
    tripoWorldGroup.children.forEach((child) => {
      child.material?.dispose?.()
      child.geometry?.dispose?.()
    })
    tripoWorldGroup.clear()
  }

  const loadTripoSplatWorld = ({worldUrl, sourceImageUrl, sceneType} = {}) => {
    if (sceneType === 'panorama_scene') {
      const panoramaUrl = sourceImageUrl || worldUrl
      if (!panoramaUrl) return
      clearTripoWorld()
      applyLayeredPanorama({imageUrl: panoramaUrl})
      status.textContent = 'Generated 360 scene world loaded as an immersive photosphere.'
      return
    }

    if (!worldUrl) return
    clearTripoWorld()
    status.textContent = 'Loading generated TripoSplat 3D object reconstruction...'

    if (!/\.ply(\?|#|$)/i.test(worldUrl)) {
      const link = document.createElement('a')
      link.href = worldUrl
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      link.textContent = 'Open generated 3D world file'
      link.className = 'tour360__download'
      overlay.querySelector('.tour360__content')?.appendChild(link)
      status.textContent = 'Generated SPLAT file is ready. Open it with a Gaussian-splat viewer from the new link.'
      return
    }

    new PLYLoader().load(worldUrl, (geometry) => {
      normalizePlyGeometry(geometry)
      const model = createPlyViewerObject(geometry, {pointSize: 0.018})
      const radius = geometry.boundingSphere?.radius || 1
      model.scale.setScalar(70 / Math.max(radius, 0.001))
      model.position.set(0, -18, -80)
      tripoWorldGroup.add(model)
      if (sourceImageUrl) applyLayeredPanorama({imageUrl: sourceImageUrl})
      status.textContent = `TripoSplat object reconstruction loaded as a ${model.userData.renderMode}. Drag or enable gyro to explore the upright model.`
    }, undefined, (error) => {
      console.error('Unable to load TripoSplat PLY world:', error)
      status.textContent = '3D world generated, but the browser could not load the PLY file. Check CORS or open the output URL directly.'
      window.open(worldUrl, '_blank', 'noopener,noreferrer')
    })
  }


  const drawLayerMask = (context, mask, width, height) => {
    context.beginPath()
    if (!mask || mask.type === 'full') {
      context.rect(0, 0, width, height)
    } else if (mask.type === 'ellipse') {
      context.ellipse((mask.x + mask.width / 2) * width, (mask.y + mask.height / 2) * height, (mask.width * width) / 2, (mask.height * height) / 2, 0, 0, Math.PI * 2)
    } else if (mask.type === 'polygon' && Array.isArray(mask.points)) {
      mask.points.forEach((point, index) => {
        const x = point.x * width
        const y = point.y * height
        if (index === 0) context.moveTo(x, y)
        else context.lineTo(x, y)
      })
      context.closePath()
    } else {
      context.rect(mask.x * width, mask.y * height, mask.width * width, mask.height * height)
    }
    context.fill()
  }

  const createSegmentedLayerTexture = (image, layer) => {
    const width = image?.naturalWidth || image?.width || 2048
    const height = image?.naturalHeight || image?.height || 1024
    const canvasTexture = document.createElement('canvas')
    canvasTexture.width = width
    canvasTexture.height = height
    const context = canvasTexture.getContext('2d')
    if (!context) return null
    context.drawImage(image, 0, 0, width, height)
    context.globalCompositeOperation = 'destination-in'
    const feather = layer.mask?.feather || 0
    const maskType = layer.mask?.type
    if (feather > 0 && maskType !== 'full' && maskType !== 'polygon') {
      // Feather symmetrically around the mask band so the layer blends into the
      // background without a hard seam. A canvas-centered radial gradient faded
      // the band edges unevenly and produced visible halos against the backdrop.
      const bandY = (layer.mask?.y ?? 0) * height
      const bandH = Math.max((layer.mask?.height ?? 1) * height, 1)
      const featherPx = Math.min(feather * height, bandH / 2)
      const gradient = context.createLinearGradient(0, bandY, 0, bandY + bandH)
      gradient.addColorStop(0, 'rgba(255,255,255,0)')
      gradient.addColorStop(Math.min(0.5, featherPx / bandH), 'rgba(255,255,255,0.92)')
      gradient.addColorStop(Math.max(0.5, 1 - featherPx / bandH), 'rgba(255,255,255,0.92)')
      gradient.addColorStop(1, 'rgba(255,255,255,0)')
      context.fillStyle = gradient
    } else {
      context.fillStyle = '#fff'
    }
    drawLayerMask(context, layer.mask, width, height)
    const segmentedTexture = new THREE.CanvasTexture(canvasTexture)
    segmentedTexture.flipY = false
    segmentedTexture.colorSpace = THREE.SRGBColorSpace
    segmentedTexture.encoding = THREE.sRGBEncoding
    segmentedTexture.needsUpdate = true
    canvasTexture.remove()
    return segmentedTexture
  }

  const applyLayeredPanorama = ({imageUrl, layeredPanorama, locationPrompt, prompt, savedLocation, metadata} = {}) => {
    if (!imageUrl) return
    activePanoramaContext = {
      imageUrl,
      locationPrompt: locationPrompt || prompt || savedLocation?.location_name || metadata?.prompt || activePanoramaContext.locationPrompt || 'Generated 360 panorama'
    }
    window.dispatchEvent(new CustomEvent('tour360-panorama-context', {detail: activePanoramaContext}))
    const normalized = getLayeredPanoramaFromResult({layeredPanorama})
    const panoramaUrl = normalizePublicPanoramaUrl(imageUrl)
    textureLoader.load(panoramaUrl, (baseTexture) => {
      baseTexture.colorSpace = THREE.SRGBColorSpace
      sphere.material.map?.dispose?.()
      sphere.material.map = baseTexture
      sphere.material.needsUpdate = true
      clearLayeredPanorama()

      normalized.layers.filter((layer) => layer.parallax > 0 || layer.mask?.type !== 'full').forEach((layer, index) => {
        const layerTexture = createSegmentedLayerTexture(baseTexture.image, layer) || null
        if (layerTexture) layerTexture.needsUpdate = true
        const material = new THREE.MeshBasicMaterial({
          map: layerTexture,
          side: THREE.BackSide,
          transparent: true,
          opacity: layer.opacity,
          depthWrite: false,
          depthFunc: THREE.LessEqualDepth,
          depthTest: true,
          blending: layer.blendMode === 'additive' ? THREE.AdditiveBlending : THREE.NormalBlending
        })
        const mesh = new THREE.Mesh(new THREE.SphereGeometry(500 * layer.scale, 128, 80), material)
        mesh.userData.layeredPanorama = layer
        mesh.renderOrder = layer.zIndex || index + 1
        layeredPanoramaGroup.add(mesh)
      })
      status.textContent = normalized.layers.length > 1
        ? 'Segmented layered panorama loaded with inpaint/depth metadata for subtle parallax.'
        : '360 panorama loaded.'
    }, undefined, (error) => {
      console.error('360 Tour panorama texture failed to load', panoramaUrl, error)
      status.textContent = 'Panorama image could not load (the storage URL returned an error). Make sure the panoramas bucket is public and the URL uses the public endpoint.'
    })
  }

  window.sphere = sphere;  // Make sphere accessible for 360 generator
  window.loadLayeredPanorama = applyLayeredPanorama
  window.loadTripoSplatWorld = loadTripoSplatWorld

  let yaw = 0
  let pitch = 0
  let dragging = false
  let lastX = 0
  let lastY = 0
  let gyroEnabled = false
  let gyroTarget = null
  let frameId
  const pointerDepth = new THREE.Vector2(0, 0)
  const setPointerDepth = (clientX = window.innerWidth / 2, clientY = window.innerHeight / 2) => {
    pointerDepth.set((clientX / window.innerWidth - 0.5) * 2, (clientY / window.innerHeight - 0.5) * -2)
  }
  const guide = buildTourGuide({
    onStatus: (text) => { status.textContent = text },
    onTranscript: (text) => { status.textContent = text },
  })
  const voiceButton = overlay.querySelector('[data-voice-agent]')
  const voicePanel = overlay.querySelector('[data-voice-agent-panel]')
  const voiceTranscript = overlay.querySelector('[data-voice-agent-transcript]')
  const voiceAgent = createGeminiLiveVoiceAgent({
    vertexProxyUrl: VERTEX_LIVE_PROXY_URL,
    vertexProjectId: VERTEX_PROJECT_ID,
    vertexLocation: VERTEX_LOCATION,
    model: GEMINI_LIVE_MODEL,
    getContext: () => ({...activePanoramaContext, canvas}),
    onStatus: (text) => { status.textContent = text },
    onTranscript: (text) => { voiceTranscript.textContent = text }
  })
  const resize = () => {
    const width = Math.max(canvas.clientWidth || overlay.clientWidth || window.innerWidth, 1)
    const height = Math.max(canvas.clientHeight || overlay.clientHeight || window.innerHeight, 1)
    renderer.setSize(width, height, false)
    camera.aspect = renderer.domElement.width / Math.max(renderer.domElement.height, 1)
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
  }
  const render = () => {
    if (gyroEnabled && gyroTarget) {
      camera.rotation.x = THREE.MathUtils.lerp(camera.rotation.x, gyroTarget.x, 0.14)
      camera.rotation.y = THREE.MathUtils.lerp(camera.rotation.y, gyroTarget.y, 0.14)
      camera.rotation.z = THREE.MathUtils.lerp(camera.rotation.z, gyroTarget.z, 0.14)
    } else {
      camera.rotation.set(pitch, yaw, 0, 'YXZ')
    }
    // Camera drifts slightly for a subtle living-room presence.
    camera.position.set(
      pointerDepth.x * 1.4,
      pointerDepth.y * 0.7,
      Math.sin(performance.now() * 0.00045) * 0.35
    )
    // Layered parallax: each layer stays fixed in world space (aligned with the
    // background photosphere) and is shifted by a small depth-based offset
    // opposite the camera look direction. Rotating/UV-panning the layer spheres
    // by a fraction of yaw/pitch caused the masked bands to slide across the
    // background, producing the visible seams and misalignment.
    const cameraForward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion)
    layeredPanoramaGroup.children.forEach((mesh) => {
      const layer = mesh.userData.layeredPanorama
      if (!layer) return
      if (mesh.material) mesh.material.needsUpdate = true
      // Keep the layer aligned with the background (no per-layer rotation).
      mesh.rotation.set(0, 0, 0)
      if (!layer.parallax || !mesh.material?.map) return
      const depthFactor = (1 - (layer.depth ?? 1)) * 14
      mesh.position.copy(cameraForward).multiplyScalar(-depthFactor * layer.parallax)
    })
    renderer.render(scene, camera)
    frameId = requestAnimationFrame(render)
  }
  const onOrientation = (event) => {
    if (!gyroEnabled || event.alpha == null || !Number.isFinite(event.alpha)) return
    const beta = THREE.MathUtils.clamp(Number.isFinite(event.beta) ? event.beta : 0, -75, 75)
    const gamma = THREE.MathUtils.clamp(Number.isFinite(event.gamma) ? event.gamma : 0, -55, 55)
    const alpha = THREE.MathUtils.euclideanModulo(event.alpha, 360)
    pointerDepth.lerp(new THREE.Vector2(gamma / 55, -beta / 75), 0.18)
    gyroTarget = {
      x: THREE.MathUtils.degToRad(beta) - Math.PI / 2,
      y: THREE.MathUtils.degToRad(alpha),
      z: -THREE.MathUtils.degToRad(gamma),
    }
  }
  canvas.addEventListener('pointerdown', (event) => { dragging = true; lastX = event.clientX; lastY = event.clientY; setPointerDepth(event.clientX, event.clientY); canvas.setPointerCapture(event.pointerId) })
  canvas.addEventListener('pointermove', (event) => {
    if (!dragging) return
    gyroEnabled = false
    gyroTarget = null
    overlay.querySelector('[data-gyro]').textContent = 'Enable Gyro'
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

  // ----- Default Pano section + Pano Upload Mode -----
  const panoDefaultGrid = overlay.querySelector('[data-pano-default-grid]')
  const panoUserGrid = overlay.querySelector('[data-pano-user-grid]')
  const panoUploadPanel = overlay.querySelector('[data-pano-upload-panel]')
  const panoUploadToggle = overlay.querySelector('[data-pano-upload-toggle]')
  const panoUploadForm = overlay.querySelector('[data-pano-upload-form]')

  const PLACEHOLDER_PANO_SVG = 'data:image/svg+xml;utf8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 160"><defs><linearGradient id="pg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0a1530"/><stop offset="1" stop-color="#221a4f"/></linearGradient></defs><rect width="320" height="160" fill="url(#pg)"/><g fill="none" stroke="#7ce0ff" stroke-width="2" opacity="0.6"><circle cx="160" cy="80" r="46"/><path d="M160 34 L160 126 M114 80 L206 80"/></g></svg>'
  )

  const renderPanoCard = (pano) => {
    const safeName = escapeHtml(pano.name)
    const safeTime = escapeHtml(pano.transactionTime || '')
    const safeDesc = escapeHtml(pano.description || '')
    const safeUrl = escapeHtml(pano.imageUrl || '')
    const safeId = escapeHtml(pano.id)
    return `
      <button class="pano-card" type="button" data-pano-id="${safeId}" data-pano-url="${safeUrl}" role="listitem">
        <span class="pano-card__media">
          <img src="${safeUrl || PLACEHOLDER_PANO_SVG}" alt="${safeName} preview" loading="lazy" onerror="this.src='${PLACEHOLDER_PANO_SVG}'">
          ${safeTime ? `<span class="pano-card__time">${safeTime}</span>` : ''}
        </span>
        <span class="pano-card__body">
          <span class="pano-card__name">${safeName}</span>
          ${safeDesc ? `<span class="pano-card__desc">${safeDesc}</span>` : ''}
        </span>
      </button>`
  }

  const renderPanoGrid = (grid, panoramas, emptyMessage) => {
    if (!grid) return
    grid.innerHTML = panoramas.length
      ? panoramas.map(renderPanoCard).join('')
      : `<p class="pano-grid__hint">${escapeHtml(emptyMessage)}</p>`
  }

  const refreshDefaultPanos = async () => {
    renderPanoGrid(panoDefaultGrid, [], 'Loading default panoramas…')
    const panoramas = await loadDefaultPanoramas(PANO_DEFAULT_LIMIT)
    renderPanoGrid(panoDefaultGrid, panoramas, 'No default panoramas yet. The admin can curate up to 5 via #admin/panoupload.')
  }

  const refreshUserPanos = async () => {
    const userId = authModal.getSession()?.user?.id
    if (!userId) { renderPanoGrid(panoUserGrid, [], 'Sign in to upload and view your custom panoramas.'); return }
    const panoramas = await loadUserPanoramas(userId)
    renderPanoGrid(panoUserGrid, panoramas, 'No uploaded panoramas yet. Upload one above.')
  }

  const loadPanoIntoViewer = (pano) => {
    if (!pano?.imageUrl) return
    applyLayeredPanorama({imageUrl: pano.imageUrl, locationPrompt: pano.name || 'Selected panorama'})
    status.textContent = `Loaded "${pano.name}" into the 360 viewer.`
  }

  const handlePanoGridClick = (event) => {
    const card = event.target.closest('[data-pano-id]')
    if (!card) return
    const url = card.dataset.panoUrl
    const name = card.querySelector('.pano-card__name')?.textContent || 'Selected panorama'
    loadPanoIntoViewer({imageUrl: url, name})
  }

  panoDefaultGrid?.addEventListener('click', handlePanoGridClick)
  panoUserGrid?.addEventListener('click', handlePanoGridClick)

  panoUploadToggle?.addEventListener('click', () => {
    const willOpen = panoUploadPanel.hidden
    panoUploadPanel.hidden = !willOpen
    panoUploadToggle.textContent = willOpen ? 'Close Pano Upload' : 'Pano Upload Mode'
    panoUploadToggle.setAttribute('aria-expanded', String(willOpen))
    if (willOpen) refreshUserPanos()
  })

  panoUploadForm?.addEventListener('submit', async (event) => {
    event.preventDefault()
    const formEl = event.currentTarget
    const submitButton = formEl.querySelector('.pano-upload__submit')
    const formData = new FormData(formEl)
    const file = formData.get('file')
    const userId = authModal.getSession()?.user?.id
    if (!userId) { status.textContent = 'Please sign in before uploading a panorama.'; return }
    if (!file || !file.size) { status.textContent = 'Please choose a panorama image file.'; return }
    submitButton.disabled = true
    status.textContent = 'Uploading panorama…'
    try {
      const result = await uploadCustomPanorama(file, {
        userId,
        name: String(formData.get('name') || '').trim() || 'Custom Panorama',
        description: String(formData.get('description') || '').trim(),
        transactionTime: String(formData.get('transactionTime') || '').trim(),
      })
      status.textContent = 'Panorama uploaded and ready to load.'
      formEl.reset()
      await refreshUserPanos()
      loadPanoIntoViewer(result.panorama)
    } catch (error) {
      status.textContent = error.message || 'Panorama upload failed.'
    } finally {
      submitButton.disabled = false
    }
  })

  refreshDefaultPanos()
  if (authModal.getSession()?.user?.id) refreshUserPanos()
  // Live-refresh the Default Pano grid when the admin curates the catalog via #admin/panoupload.
  window.addEventListener('pano-default-catalog-change', refreshDefaultPanos)

  tourToggle.addEventListener('click', () => {
    setTourControlsExpanded(!hud.classList.contains('tour360__hud--expanded'))
  })

  const setMenuOpen = (open) => {
    menuList.hidden = !open
    menuToggle.setAttribute('aria-expanded', String(open))
  }
  menuToggle.addEventListener('click', (event) => {
    event.stopPropagation()
    setMenuOpen(menuList.hidden)
  })
  overlay.addEventListener('click', (event) => {
    if (!menuList.hidden && !menuList.contains(event.target) && event.target !== menuToggle) {
      setMenuOpen(false)
    }
  })
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !menuList.hidden) setMenuOpen(false)
  })

  overlay.querySelector('[data-auth-open="login"]').addEventListener('click', () => authModal.open('login'))
  overlay.querySelector('[data-auth-open="signup"]').addEventListener('click', () => authModal.open('signup'))
  overlay.querySelector('[data-auth-open="profile"]').addEventListener('click', () => profileModal.open())
  overlay.querySelector('[data-auth-logout]').addEventListener('click', async () => {
    if (supabase) await supabase.auth.signOut()
    updateAuthMenu({session: null, profile: null})
    status.textContent = 'Logged out successfully.'
  })
  overlay.querySelector('[data-tour-guide]').addEventListener('click', guide.start)
  overlay.querySelector('[data-tour-next]').addEventListener('click', guide.next)
  voiceButton.addEventListener('click', async () => {
    const active = voiceButton.getAttribute('aria-pressed') === 'true'
    if (active) {
      await voiceAgent.stop()
      voiceButton.setAttribute('aria-pressed', 'false')
      voiceButton.textContent = 'AI Voice Agent'
      voicePanel.hidden = true
      return
    }
    try {
      await voiceAgent.start()
      voiceButton.setAttribute('aria-pressed', 'true')
      voiceButton.textContent = 'Stop AI Voice'
      voicePanel.hidden = false
    } catch (error) {
      status.textContent = error.message || 'Unable to start Gemini Live Voice Agent.'
    }
  })
  overlay.querySelector('[data-gyro]').addEventListener('click', async (event) => {
    try {
      if (typeof window.DeviceOrientationEvent?.requestPermission === 'function') {
        const permission = await window.DeviceOrientationEvent.requestPermission()
        if (permission !== 'granted') {
          status.textContent = 'Gyro permission was not granted. You can still drag the panorama manually.'
          return
        }
      }
      gyroEnabled = !gyroEnabled
      gyroTarget = null
      event.currentTarget.textContent = gyroEnabled ? 'Disable Gyro' : 'Enable Gyro'
      status.textContent = gyroEnabled
        ? 'Phone gyro is enabled. Move your phone slowly for the smoothest 360 view.'
        : 'Phone gyro is off. Drag to look around manually.'
    } catch (error) {
      gyroEnabled = false
      gyroTarget = null
      event.currentTarget.textContent = 'Enable Gyro'
      status.textContent = 'Gyro is unavailable on this device/browser. Drag to look around manually.'
      console.warn('Unable to enable device orientation controls:', error)
    }
  })
  const blobToDataUrl = (blob) => new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })

  const getProfileImageUrl = () => {
    try {
      const profile = JSON.parse(window.localStorage?.getItem('portal-profile') || '{}')
      return profile.profileImageUrl || ''
    } catch (_error) { return '' }
  }

  const openCapturedImageViewer = ({ mode, imageUrl, imageData, blob }) => {
    const viewer = document.createElement('div')
    viewer.className = 'capture-workflow'
    const isReconstruction = mode === '3d'
    const isSelfie = mode === 'selfie'
    const runtime = {renderer: null, frameId: null}
    const disposeModal3DViewer = () => {
      if (runtime.frameId) cancelAnimationFrame(runtime.frameId)
      runtime.scene?.traverse?.((object) => {
        object.geometry?.dispose?.()
        object.material?.dispose?.()
      })
      runtime.renderer?.dispose?.()
      runtime.renderer = null
      runtime.frameId = null
    }
    const showModal3DViewer = (world = {}) => {
      const worldUrl = world.worldUrl || world.outputs?.find((item) => typeof item === 'string')
      const viewerBody = viewer.querySelector('[data-viewer-body]')
      if (!worldUrl || !viewerBody) return
      disposeModal3DViewer()
      viewerBody.innerHTML = /\.ply(\?|#|$)/i.test(worldUrl)
        ? '<canvas class="capture-workflow__ply-canvas" aria-label="Generated PLY 3D model viewer"></canvas>'
        : `<div class="capture-workflow__model-link"><p>Generated 3D model file is ready.</p><a href="${worldUrl}" target="_blank" rel="noopener noreferrer">Open 3D model</a></div>`
      if (!/\.ply(\?|#|$)/i.test(worldUrl)) return
      const modalCanvas = viewerBody.querySelector('canvas')
      const modalRenderer = new THREE.WebGLRenderer({canvas: modalCanvas, antialias: true, alpha: true})
      const modalScene = new THREE.Scene()
      const modalCamera = new THREE.PerspectiveCamera(55, 1, 0.01, 1000)
      modalCamera.position.set(0, 0, 4)
      modalScene.add(new THREE.AmbientLight(0xffffff, 1.2))
      runtime.renderer = modalRenderer
      runtime.scene = modalScene
      const controls = {
        yaw: 0,
        pitch: 0.18,
        distance: 4,
        dragging: false,
        pointerId: null,
        lastX: 0,
        lastY: 0,
        target: new THREE.Vector3()
      }
      const updateCamera = () => {
        controls.pitch = THREE.MathUtils.clamp(controls.pitch, -1.2, 1.2)
        controls.distance = THREE.MathUtils.clamp(controls.distance, 1.2, 12)
        modalCamera.position.set(
          Math.sin(controls.yaw) * Math.cos(controls.pitch) * controls.distance,
          Math.sin(controls.pitch) * controls.distance,
          Math.cos(controls.yaw) * Math.cos(controls.pitch) * controls.distance
        )
        modalCamera.lookAt(controls.target)
      }
      modalCanvas.addEventListener('pointerdown', (event) => {
        controls.dragging = true
        controls.pointerId = event.pointerId
        controls.lastX = event.clientX
        controls.lastY = event.clientY
        modalCanvas.setPointerCapture(event.pointerId)
      })
      modalCanvas.addEventListener('pointermove', (event) => {
        if (!controls.dragging || controls.pointerId !== event.pointerId) return
        controls.yaw -= (event.clientX - controls.lastX) * 0.008
        controls.pitch += (event.clientY - controls.lastY) * 0.008
        controls.lastX = event.clientX
        controls.lastY = event.clientY
        updateCamera()
      })
      const stopDrag = () => { controls.dragging = false; controls.pointerId = null }
      modalCanvas.addEventListener('pointerup', stopDrag)
      modalCanvas.addEventListener('pointercancel', stopDrag)
      modalCanvas.addEventListener('wheel', (event) => {
        event.preventDefault()
        controls.distance += event.deltaY * 0.004
        updateCamera()
      }, {passive: false})
      new PLYLoader().load(worldUrl, (geometry) => {
        normalizePlyGeometry(geometry)
        const model = createPlyViewerObject(geometry, {pointSize: 0.012})
        const radius = geometry.boundingSphere?.radius || 1
        model.scale.setScalar(2.6 / Math.max(radius, 0.001))
        modalScene.add(model)
        modalStatus.textContent = `PLY model loaded as a ${model.userData.renderMode}. Drag to orbit and scroll/pinch to zoom.`
        updateCamera()
        const renderModel = () => {
          const {clientWidth, clientHeight} = modalCanvas
          modalRenderer.setSize(clientWidth || 1, clientHeight || 1, false)
          modalCamera.aspect = (clientWidth || 1) / Math.max(clientHeight || 1, 1)
          modalCamera.updateProjectionMatrix()
          modalRenderer.render(modalScene, modalCamera)
          runtime.frameId = requestAnimationFrame(renderModel)
        }
        renderModel()
      }, undefined, (error) => {
        console.error('Unable to load PLY in Captured Image Viewer:', error)
        viewerBody.innerHTML = `<div class="capture-workflow__model-link"><p>PLY viewer could not load this model.</p><a href="${worldUrl}" target="_blank" rel="noopener noreferrer">Open / download PLY model</a></div>`
      })
    }
    viewer.innerHTML = `
      <div class="capture-workflow__card" role="dialog" aria-modal="true" aria-label="Captured Image Viewer">
        <button class="capture-workflow__close" type="button" data-close>&times;</button>
        <p class="capture-workflow__eyebrow">Captured Image Viewer</p>
        <h2>${isReconstruction ? '3D Reconstruction Mode' : isSelfie ? 'Selfie Mode' : 'Normal Mode'}</h2>
        <div data-viewer-body><img class="capture-workflow__preview" src="${imageUrl}" alt="Captured tour frame"></div>
        <p class="capture-workflow__status" data-status>${isReconstruction ? 'Ready to generate a TripoSplat model from this capture.' : isSelfie ? 'Ready to blend this capture with your Profile image using nano-banana-pro.' : 'Ready to save or download this captured image.'}</p>
        <div class="capture-workflow__actions">
          ${isReconstruction ? '<button type="button" data-start-3d>Start 3D Reconstruction</button>' : ''}
          ${isSelfie ? '<button type="button" data-start-selfie>Generate Travel Photography</button><a href="#" data-selfie-download download="ai-travel-photo.png" hidden>Download Travel Photo</a>' : ''}
          <a href="${imageUrl}" download="360-tour-capture.png">Download Capture</a>
          <button type="button" data-save-normal>Save to Profile</button>
        </div>
      </div>`
    document.body.appendChild(viewer)
    const modalStatus = viewer.querySelector('[data-status]')
    viewer.querySelector('[data-close]').addEventListener('click', () => { disposeModal3DViewer(); viewer.remove() })
    viewer.querySelector('[data-save-normal]').addEventListener('click', async () => {
      const userId = authModal.getSession()?.user?.id
      if (!userId) { modalStatus.textContent = 'Please log in before saving to Profile.'; return }
      modalStatus.textContent = 'Saving captured image to Profile...'
      const result = await saveCapturedImage(imageData, userId, { captureType: isReconstruction ? 'reconstruction_capture' : 'normal_capture' })
      modalStatus.textContent = result.success ? 'Saved to Profile.' : (result.error || 'Save failed.')
    })
    viewer.querySelector('[data-start-selfie]')?.addEventListener('click', async () => {
      const userId = authModal.getSession()?.user?.id
      const profileImageUrl = getProfileImageUrl()
      if (!userId) { modalStatus.textContent = 'Please log in first.'; return }
      if (!profileImageUrl) { modalStatus.textContent = 'Upload a human Profile image in Profile first.'; return }
      modalStatus.textContent = 'Generating travel photography with nano-banana-pro...'
      const result = await generateTravelPhotoFromImages(imageData, profileImageUrl, userId)
      const selfieDownload = viewer.querySelector('[data-selfie-download]')
      if (result.success) { selfieDownload.href = result.imageUrl; selfieDownload.hidden = false; modalStatus.textContent = 'Travel photo saved to Profile and ready to download.' }
      else modalStatus.textContent = result.error || 'Travel photo generation failed.'
    })
    viewer.querySelector('[data-start-3d]')?.addEventListener('click', async (event) => {
      const userId = authModal.getSession()?.user?.id
      if (!userId) { modalStatus.textContent = 'Please log in first.'; return }
      event.currentTarget.disabled = true
      modalStatus.textContent = 'Saving source capture...'
      const saved = await saveCapturedImage(imageData, userId, { captureType: 'reconstruction_capture' })
      if (!saved.success) { modalStatus.textContent = saved.error || 'Source save failed.'; event.currentTarget.disabled = false; return }
      modalStatus.textContent = 'Generating TripoSplat PLY 3D model...'
      const world = await generate3DModelFromImage(saved.imageUrl, userId, { locationId: saved.savedLocation?.id })
      if (world.success) { showModal3DViewer(world); modalStatus.textContent = 'Captured Image Viewer switched to the generated 3D PLY viewer and saved the model metadata to Profile.' }
      else { modalStatus.textContent = world.error || '3D reconstruction failed.'; event.currentTarget.disabled = false }
    })
  }

  const openCaptureModeChooser = () => {
    renderer.render(scene, camera)
    canvas.toBlob(async (blob) => {
      if (!blob) { status.textContent = 'Capture failed. Please try again.'; return }
      if (lastCapturedObjectUrl) URL.revokeObjectURL(lastCapturedObjectUrl)
      lastCapturedObjectUrl = URL.createObjectURL(blob)
      lastCapturedImageData = await blobToDataUrl(blob)
      const chooser = document.createElement('div')
      chooser.className = 'capture-mode-chooser'
      chooser.innerHTML = `
        <div class="capture-mode-chooser__card" role="dialog" aria-modal="true" aria-label="Choose capture workflow">
          <button type="button" data-close>&times;</button><h2>Choose Capture Mode</h2>
          <button type="button" data-mode="selfie">Selfie Mode</button>
          <button type="button" data-mode="normal">Normal Mode</button>
          <button type="button" data-mode="3d">3D Reconstruction Mode</button>
        </div>`
      document.body.appendChild(chooser)
      chooser.querySelector('[data-close]').addEventListener('click', () => chooser.remove())
      chooser.querySelectorAll('[data-mode]').forEach((button) => button.addEventListener('click', () => {
        chooser.remove(); openCapturedImageViewer({ mode: button.dataset.mode, imageUrl: lastCapturedObjectUrl, imageData: lastCapturedImageData, blob })
      }))
    }, 'image/png')
  }

  overlay.querySelector('[data-capture]').addEventListener('click', openCaptureModeChooser)
  overlay.querySelector('[data-ar]').addEventListener('click', () => {
    cancelAnimationFrame(frameId)
    window.removeEventListener('resize', resize)
    window.removeEventListener('deviceorientation', onOrientation)
    guide.stop()
    voiceAgent.stop()
    clearLayeredPanorama()
    clearTripoWorld()
    delete window.loadLayeredPanorama
    delete window.loadTripoSplatWorld
    renderer.dispose()
    overlay.remove()
    document.body.classList.remove('tour360-active')
    startOriginalPortal()
  })
  window.addEventListener('resize', resize)
  window.addEventListener('deviceorientation', onOrientation)
  resize()
  render()

  if ('ResizeObserver' in window) {
    const resizeObserver = new ResizeObserver(() => resize())
    resizeObserver.observe(overlay)
  }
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
  const objectCatalog = getArObjectCatalog()
  const panel = document.createElement('section')
  panel.className = 'portal-panel portal-panel--collapsed'
  panel.innerHTML = `
    <div class="portal-panel__header">
      <span class="portal-panel__status"></span>
      <div class="portal-panel__title">
        <p class="portal-panel__eyebrow">AR Object Placement</p>
        <h1>Decorate Your Room</h1>
      </div>
      <button class="portal-panel__toggle" type="button" aria-expanded="false">Controls</button>
    </div>
    <div class="portal-panel__content">
    <div class="portal-panel__tracking">
      <p>8th Wall SLAM Ground Tracking: <strong>Stable</strong> <span>\u2014 choose a floor point</span></p>
      <div class="ar-object-grid" data-ar-object-grid role="listbox" aria-label="AR object catalog">
        ${objectCatalog.map(renderArObjectCard).join('')}
      </div>
      <div class="portal-panel__placement-row">
        <button class="portal-panel__recenter" type="button">Choose floor point</button>
        <button class="portal-panel__open" type="button">Place Object</button>
        <a class="portal-panel__buy" href="#" target="_blank" rel="noopener noreferrer" hidden>Buy selected furniture</a>
      </div>
      <div class="portal-panel__secondary-row">
        <button class="portal-panel__capture" type="button">Take AR Photo</button>
        <button class="portal-panel__admin" type="button">Admin Objects</button>
        <button class="portal-panel__tour" type="button">360 Tour Mode</button>
      </div>
    </div>
    <div class="portal-voice" data-state="idle">
      <div>
        <p class="portal-voice__eyebrow">Portal Voice Guide</p>
        <strong class="portal-voice__status">Select an object and place it on the floor.</strong>
      </div>
      <button class="portal-voice__toggle" type="button" disabled>Start Guide</button>
      <div class="portal-voice__transcript" aria-live="polite"></div>
    </div>
    <div class="portal-photo" hidden>
      <div>
        <p class="portal-photo__eyebrow">AR Placement Photo</p>
        <strong class="portal-photo__status">Place an object, then take a photo of it in your room.</strong>
      </div>
      <a class="portal-photo__download" href="#" download="ar-object-placement.png" hidden>Download photo</a>
    </div>
    <div class="gesture-instruction" aria-live="polite">
      <strong>Ground tracking point</strong>
      <span>Move your phone, tap a detected floor point, select an object, then press Place Object.</span>
      <meter min="0" max="1" value="1"></meter>
    </div>
    </div>
  `
  document.body.appendChild(panel)

  const tracking = panel.querySelector('.portal-panel__tracking')
  const toggleButton = panel.querySelector('.portal-panel__toggle')
  const tourButton = panel.querySelector('.portal-panel__tour')
  const adminButton = panel.querySelector('.portal-panel__admin')
  const buyLink = panel.querySelector('.portal-panel__buy')
  const objectGrid = panel.querySelector('[data-ar-object-grid]')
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
  let currentObjects = objectCatalog
  let selectedObjectId = currentObjects[0]?.id || ''
  const setSelectedCard = (id) => {
    selectedObjectId = id
    objectGrid.querySelectorAll('[data-ar-object-id]').forEach((card) => {
      const active = card.dataset.arObjectId === id
      card.setAttribute('aria-selected', String(active))
      card.classList.toggle('ar-object-card--selected', active)
      card.querySelector('.ar-object-card__cta').textContent = active ? 'Selected' : 'Select'
    })
  }
  const updateBuyLink = () => {
    const object = currentObjects.find((item) => item.id === selectedObjectId)
    buyLink.hidden = !object?.affiliateUrl
    if (object?.affiliateUrl) buyLink.href = object.affiliateUrl
    buyLink.textContent = object?.affiliateUrl ? `Buy ${object.name}` : 'Buy selected furniture'
  }
  const refreshObjectSelector = (objects = getArObjectCatalog()) => {
    currentObjects = objects.map(normalizeArObject)
    objectGrid.innerHTML = currentObjects.map(renderArObjectCard).join('')
    if (!currentObjects.some((item) => item.id === selectedObjectId)) {
      selectedObjectId = currentObjects[0]?.id || ''
    }
    setSelectedCard(selectedObjectId)
    updateBuyLink()
  }
  objectGrid.addEventListener('click', (event) => {
    const card = event.target.closest('[data-ar-object-id]')
    if (!card) return
    setSelectedCard(card.dataset.arObjectId)
    updateBuyLink()
    const object = currentObjects.find((item) => item.id === card.dataset.arObjectId)
    window.dispatchEvent(new CustomEvent('ar-object-select', {detail: {object}}))
  })
  objectGrid.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    const card = event.target.closest('[data-ar-object-id]')
    if (!card) return
    event.preventDefault()
    card.click()
  })
  const adminPanel = createArObjectAdminPanel({onObjectsChange: refreshObjectSelector})
  adminButton.hidden = true
  if (supabase) supabase.auth.getSession().then(async ({data}) => {
    const email = data.session?.user?.email || ''
    if (email.toLowerCase() === ADMIN_EMAIL) adminButton.hidden = false
  })
  loadRemoteArObjects().then(refreshObjectSelector)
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

  adminButton.addEventListener('click', async () => {
    if (!supabase) return
    const {data} = await supabase.auth.getSession()
    const email = data.session?.user?.email || ''
    if (email.toLowerCase() !== ADMIN_EMAIL) return
    adminPanel.open()
  })

  window.addEventListener('ar-object-catalog-change', (event) => refreshObjectSelector(event.detail.objects))

  recenterButton.addEventListener('click', () => {
    window.dispatchEvent(new CustomEvent('portal-recenter-request'))
  })

  openButton.addEventListener('click', () => {
    window.dispatchEvent(new CustomEvent('portal-open-request', {detail: {object: currentObjects.find((item) => item.id === selectedObjectId)}}))
  })

  captureButton.addEventListener('click', () => {
    captureButton.disabled = true
    photoPanel.hidden = false
    photoStatus.textContent = 'Preparing your AR object photo...'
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
    const status = event.detail.isInsidePortal ? 'Object placement active' : 'Object placed on floor'
    panel.dataset.portalState = event.detail.isInsidePortal ? 'inside' : 'outside'
    panel.querySelector('h1').textContent = status
    captureButton.disabled = false
    photoPanel.hidden = false
    if (event.detail.isInsidePortal) {
      photoStatus.textContent = 'Frame the placed object, then tap Take AR Photo.'
    }
    voiceButton.disabled = !event.detail.isInsidePortal
    if (event.detail.isInsidePortal) {
      voiceStatus.textContent = 'Object placement ready. Tap Start Guide for guidance.'
      voiceAgent.announceEntry()
    } else {
      voiceEnabled = false
      voiceAgent.stop()
      voiceStatus.textContent = 'Select an object and place it on the floor.'
      photoDownload.hidden = true
    }
  })

  window.addEventListener('portal-photo-captured', (event) => {
    captureButton.disabled = panel.dataset.portalState !== 'inside'
    photoPanel.hidden = false
    if (event.detail?.url) {
      photoDownload.href = event.detail.url
      photoDownload.download = event.detail.filename || 'ar-object-placement.png'
      photoDownload.hidden = false
      setControlsExpanded(true)
      photoStatus.textContent = 'Photo ready. Tap Download photo to save your AR placement.'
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

const openAdminPanelRoute = async () => {
  if (!supabase) {
    window.alert('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to access the admin panel.')
    return
  }
  const {data} = await supabase.auth.getSession()
  const email = data.session?.user?.email || ''
  if (email.toLowerCase() !== ADMIN_EMAIL) {
    window.alert(`Admin access is restricted to ${ADMIN_EMAIL}. Please sign in with that account.`)
    const authModal = createAuthModal({})
    authModal.open('login')
    return
  }
  await loadRemoteArObjects()
  const adminPanel = createArObjectAdminPanel({onObjectsChange: () => loadRemoteArObjects()})
  adminPanel.open()
}

// Admin route for curating the Default Pano catalog (up to 5 panoramas).
// Opens a modal that uploads a panorama to the `panoramas` storage bucket
// and inserts a row into `default_panoramas` with an optional transaction time.
const createPanoUploadAdminPanel = ({onCatalogChange} = {}) => {
  let modal
  const renderCatalog = async () => {
    const tbody = modal?.querySelector('[data-pano-admin-tbody]')
    if (!tbody || !supabase) return
    const {data, error} = await supabase
      .from('default_panoramas')
      .select('id, name, transaction_time, image_url, sort_order, is_active')
      .order('sort_order', {ascending: true, nullsFirst: false})
      .order('created_at', {ascending: false})
    if (error) { tbody.innerHTML = `<tr><td colspan="4">${escapeHtml(error.message)}</td></tr>`; return }
    tbody.innerHTML = (data || []).map((item) => `
      <tr>
        <td><img class="pano-admin__thumb" src="${escapeHtml(normalizePublicPanoramaUrl(item.image_url))}" alt="${escapeHtml(item.name)}" loading="lazy"></td>
        <td>${escapeHtml(item.name)}</td>
        <td>${escapeHtml(item.transaction_time || '\u2014')}</td>
        <td>
          <button type="button" data-pano-admin-toggle="${escapeHtml(item.id)}">${item.is_active ? 'Hide' : 'Show'}</button>
          <button type="button" data-pano-admin-delete="${escapeHtml(item.id)}">Delete</button>
        </td>
      </tr>`).join('') || '<tr><td colspan="4">No default panoramas yet. Upload up to 5 below.</td></tr>'
    tbody.querySelectorAll('[data-pano-admin-toggle]').forEach((btn) => btn.addEventListener('click', async () => {
      if (!supabase) return
      await supabase.from('default_panoramas').update({is_active: !btn.textContent.includes('Hide') ? true : false}).eq('id', btn.dataset.panoAdminToggle)
      renderCatalog()
      onCatalogChange?.()
    }))
    tbody.querySelectorAll('[data-pano-admin-delete]').forEach((btn) => btn.addEventListener('click', async () => {
      if (!supabase) return
      await supabase.from('default_panoramas').delete().eq('id', btn.dataset.panoAdminDelete)
      renderCatalog()
      onCatalogChange?.()
    }))
  }

  const open = () => {
    modal?.remove()
    modal = document.createElement('section')
    modal.className = 'admin-panel admin-panel--pano'
    modal.innerHTML = `
      <div class="admin-panel__dialog" role="dialog" aria-modal="true" aria-labelledby="pano-admin-title">
        <button class="admin-panel__close" type="button" data-admin-close>&times;</button>
        <p class="admin-panel__note">Admin panel</p>
        <h2 id="pano-admin-title">Default Pano Upload</h2>
        <p class="admin-panel__status">Curate up to ${PANO_DEFAULT_LIMIT} default 360 panoramas shown in 360 Tour Mode. A transaction time keeps them ordered (e.g. "1885").</p>
        <form class="admin-login-form" data-pano-admin-form>
          <label>Image file<input type="file" name="file" accept="image/*" required></label>
          <label>Name<input type="text" name="name" required placeholder="Bagan sunrise"></label>
          <label>Transaction time<input type="text" name="transactionTime" placeholder="1885"></label>
          <label>Sort order<input type="number" name="sortOrder" min="0" step="1" value="0"></label>
          <button type="submit">Upload default panorama</button>
        </form>
        <table><thead><tr><th>Preview</th><th>Name</th><th>Time</th><th>Actions</th></tr></thead><tbody data-pano-admin-tbody></tbody></table>
      </div>`
    document.body.appendChild(modal)
    modal.querySelectorAll('[data-admin-close]').forEach((btn) => btn.addEventListener('click', () => modal.remove()))
    modal.querySelector('[data-pano-admin-form]').addEventListener('submit', async (event) => {
      event.preventDefault()
      if (!supabase) return
      const {data: sessionData} = await supabase.auth.getSession()
      const userId = sessionData?.session?.user?.id
      if (!userId) { modal.querySelector('.admin-panel__status').textContent = 'Please sign in first.'; return }
      const formData = new FormData(event.currentTarget)
      const file = formData.get('file')
      if (!file || !file.size) return
      const status = modal.querySelector('.admin-panel__status')
      status.textContent = 'Uploading default panorama…'
      try {
        const ext = (file.name || '').split('.').pop() || 'jpg'
        const path = `default/${userId}/${Date.now()}-${(formData.get('name') || 'pano').toString().replace(/[^\w.-]+/g, '_')}.${ext}`
        const {error: uploadError} = await supabase.storage.from('panoramas').upload(path, file, {contentType: file.type || 'image/jpeg', upsert: false})
        if (uploadError) throw new Error(uploadError.message)
        const {data: publicUrlData} = supabase.storage.from('panoramas').getPublicUrl(path)
        const imageUrl = normalizePublicPanoramaUrl(publicUrlData?.publicUrl)
        if (!imageUrl) throw new Error('Upload succeeded but no public URL returned.')
        const {error: insertError} = await supabase.from('default_panoramas').insert({
          name: String(formData.get('name') || '').trim(),
          transaction_time: String(formData.get('transactionTime') || '').trim() || null,
          image_url: imageUrl,
          sort_order: Number(formData.get('sortOrder')) || 0,
          is_active: true,
          created_by: userId,
        })
        if (insertError) throw new Error(insertError.message)
        status.textContent = 'Default panorama added.'
        event.currentTarget.reset()
        renderCatalog()
        onCatalogChange?.()
      } catch (error) {
        status.textContent = error.message || 'Upload failed.'
      }
    })
    renderCatalog()
  }
  return {open, refresh: renderCatalog}
}

const openPanoUploadAdminRoute = async () => {
  if (!supabase) {
    window.alert('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to access the admin panel.')
    return
  }
  const {data} = await supabase.auth.getSession()
  const email = data.session?.user?.email || ''
  if (email.toLowerCase() !== ADMIN_EMAIL) {
    window.alert(`Admin access is restricted to ${ADMIN_EMAIL}. Please sign in with that account.`)
    const authModal = createAuthModal({})
    authModal.open('login')
    return
  }
  const panoAdmin = createPanoUploadAdminPanel({onCatalogChange: () => window.dispatchEvent(new CustomEvent('pano-default-catalog-change'))})
  panoAdmin.open()
}

const handleHashRoute = () => {
  const hash = (window.location.hash || '').toLowerCase()
  if (hash === '#admin/panoupload' || hash.startsWith('#admin/panoupload/')) {
    openPanoUploadAdminRoute()
  } else if (hash === '#admin' || hash.startsWith('#admin/')) {
    openAdminPanelRoute()
  }
}

const initializeApp = () => {
  start360TourMode()
  handleHashRoute()
  window.addEventListener('hashchange', handleHashRoute)
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initializeApp, {once: true})
} else {
  initializeApp()
}
