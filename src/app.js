// app.js is the main entry point for the SLAM-tracked Magic Portal app.

import {initScenePipelineModule} from './threejs-scene-init'
import * as THREE from 'three'
import {startPagodaTour} from './babylon-pagoda-tour'

window.THREE = THREE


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
  const pickVoice = () => getVoices().find((voice) => /my|burmese|zawgyi/i.test(`${voice.name} ${voice.lang}`)) ||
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
  panel.className = 'portal-panel'
  panel.innerHTML = `
    <div class="portal-panel__header">
      <span class="portal-panel__status"></span>
      <div>
        <p class="portal-panel__eyebrow">Portal Controls</p>
        <h1>Door Portal</h1>
      </div>
    </div>
    <div class="portal-panel__tracking">
      <p>8th Wall Ground Tracking: <strong>Stable</strong> <span>\u2014 choose a ground point</span></p>
      <button class="portal-panel__recenter" type="button">Choose ground point</button>
      <button class="portal-panel__open" type="button">Open Portal</button>
      <button class="portal-panel__capture" type="button" disabled>Take Portal Photo</button>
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
  `
  document.body.appendChild(panel)

  const tracking = panel.querySelector('.portal-panel__tracking')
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
  buildHomePage({onExplore: startOriginalPortal, onVRMode: startVRPortal, onInteractiveTour: startPagodaTour})
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initializeApp, {once: true})
} else {
  initializeApp()
}
