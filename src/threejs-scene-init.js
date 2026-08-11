// Defines an 8th Wall XR Camera Pipeline Module that places SLAM-tracked
// cultural and furniture 3D objects on the detected ground plane.
import * as THREE from 'three'
import {LumaSplatsThree} from '@lumaai/luma-web'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import defaultObjectUrl from './assets/pagoda.glb?url'

const DEFAULT_WORLD_CONFIG = {
  photosphere: {
    url: 'https://res.cloudinary.com/lfupufmw/image/upload/v1785944695/shot-panoramic-composition-living-room_spqbyi.jpg',
    radius: 100,
    position: [0, 0, 0],
    rotation: [0, 0, 0],
  },
  glb: {
    url: '',
    position: [0, 0, -1.6],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
  },
  gaussianSplat: {
    source: '',
    position: [0, 0, -1.2],
    rotation: [0, Math.PI, 0],
    scale: [0.58, 0.58, 0.58],
  },
}

const OBJECT_REVEAL_HEIGHT_METERS = 1.2
const PORTAL_DRAG_SENSITIVITY = 0.0038
const MAX_TAP_MOVEMENT = 10
const PLACEMENT_DISTANCE_METERS = 3.6

const applyTransform = (object, transform = {}) => {
  if (!object) return
  const {position, rotation, scale} = transform
  if (position) object.position.fromArray(position)
  if (rotation) object.rotation.set(rotation[0], rotation[1], rotation[2])
  if (scale) object.scale.fromArray(scale)
}

const fitObjectToHeight = (object, targetHeight) => {
  const box = new THREE.Box3().setFromObject(object)
  const size = box.getSize(new THREE.Vector3())
  const height = size.y || 1
  const scale = targetHeight / height
  object.scale.multiplyScalar(scale)
  box.setFromObject(object)
  const center = box.getCenter(new THREE.Vector3())
  const minY = box.min.y
  object.position.sub(new THREE.Vector3(center.x, minY, center.z))
  return scale
}

const playPortalEntrySound = (() => {
  let entryAudioContext
  return () => {
    const AudioContext = window.AudioContext || window.webkitAudioContext
    if (!AudioContext) return

    entryAudioContext ||= new AudioContext()
    if (entryAudioContext.state === 'suspended') entryAudioContext.resume()

    const now = entryAudioContext.currentTime
    const gain = entryAudioContext.createGain()
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(0.24, now + 0.05)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.9)
    gain.connect(entryAudioContext.destination)

    ;[220, 329.63, 440].forEach((frequency, index) => {
      const oscillator = entryAudioContext.createOscillator()
      oscillator.type = index === 0 ? 'sine' : 'triangle'
      oscillator.frequency.setValueAtTime(frequency, now)
      oscillator.frequency.exponentialRampToValueAtTime(frequency * 1.16, now + 0.65)
      oscillator.connect(gain)
      oscillator.start(now + index * 0.04)
      oscillator.stop(now + 0.95)
    })
  }
})()

export const initScenePipelineModule = () => {
  const clock = new THREE.Clock()
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  const raycaster = new THREE.Raycaster()
  const selectedGroundPoint = new THREE.Vector3(0, 0, -PLACEMENT_DISTANCE_METERS)
  const dragRight = new THREE.Vector3()
  const dragForward = new THREE.Vector3()
  const cameraPortalPosition = new THREE.Vector3()
  const smoothedCameraPosition = new THREE.Vector3()
  let hasSmoothedCameraPosition = false
  let marker
  let markerPulse
  let placedObjectGroup
  let placedObjectRoot
  let objectMixer
  let objectActions = []
  let portalRaised = false
  let portalWorld
  let lumaSplats
  let photosphere
  let floor
  let selectedArObject = {id: 'cultural-pagoda', name: 'Cultural Pagoda Decor', url: defaultObjectUrl, scale: 0.55}
  let gltfLoader
  let isInsidePortal = false
  let worldConfig = JSON.parse(JSON.stringify(DEFAULT_WORLD_CONFIG))

  const dispatchTrackingStatus = (message = 'Move your phone to choose a floor point, then tap Place Object.') => {
    window.dispatchEvent(new CustomEvent('portal-tracking-change', {
      detail: {canEnter: portalRaised, source: '8th-wall-slam-ground', state: 'stable', message},
    }))
  }

  const updatePlacementUi = (state, message) => {
    window.dispatchEvent(new CustomEvent('portal-placement-change', {detail: {state, message}}))
  }

  const orientToCameraOnGround = (object, camera) => {
    const dx = camera.position.x - object.position.x
    const dz = camera.position.z - object.position.z
    object.rotation.set(0, Math.atan2(dx, dz), 0)
  }

  const setPlacementPointFromScreen = (screenX = window.innerWidth / 2, screenY = window.innerHeight / 2) => {
    const {camera} = XR8.Threejs.xrScene()
    const ndc = new THREE.Vector2((screenX / window.innerWidth) * 2 - 1, -(screenY / window.innerHeight) * 2 + 1)
    raycaster.setFromCamera(ndc, camera)
    const hit = new THREE.Vector3()
    if (!raycaster.ray.intersectPlane(groundPlane, hit) || hit.distanceTo(camera.position) < 0.35) {
      const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion)
      forward.y = 0
      forward.normalize()
      hit.copy(camera.position).addScaledVector(forward, PLACEMENT_DISTANCE_METERS)
      hit.y = 0
    }
    selectedGroundPoint.copy(hit)
    if (marker) {
      marker.position.copy(selectedGroundPoint)
      orientToCameraOnGround(marker, camera)
    }
    updatePlacementUi('ready', 'Floor point selected. Choose an object, then press Place Object.')
  }

  const raisePortalAtSelectedPoint = (event = {}) => {
    if (event.detail?.object) selectedArObject = event.detail.object
    if (!placedObjectGroup) return
    const {camera} = XR8.Threejs.xrScene()
    portalRaised = true
    placedObjectGroup.visible = true
    placedObjectGroup.position.copy(selectedGroundPoint)
    placedObjectGroup.userData.revealProgress = 0
    orientToCameraOnGround(placedObjectGroup, camera)
    if (marker) marker.visible = false
    loadSelectedArObject()
    playPortalEntrySound()
    updatePlacementUi('opened', `${selectedArObject.name || 'AR object'} placed on the detected floor. Drag to adjust or choose another object.`)
    dispatchTrackingStatus('AR object placed with 8th Wall SLAM ground tracking.')
  }

  const createPlacementMarker = (scene) => {
    const group = new THREE.Group()
    group.name = 'ground-placement-point-ui'
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.38, 96),
      new THREE.MeshBasicMaterial({color: 0x7ce0ff, transparent: true, opacity: 0.9, side: THREE.DoubleSide})
    )
    ring.rotation.x = -Math.PI / 2
    const dot = new THREE.Mesh(
      new THREE.CircleGeometry(0.075, 40),
      new THREE.MeshBasicMaterial({color: 0xffd76b, transparent: true, opacity: 0.95, side: THREE.DoubleSide})
    )
    dot.rotation.x = -Math.PI / 2
    markerPulse = ring
    group.add(ring, dot)
    scene.add(group)
    marker = group
  }

  const createFurniturePrimitive = () => {
    const group = new THREE.Group()
    const material = new THREE.MeshStandardMaterial({color: 0xc89b6a, roughness: 0.72, metalness: 0.08})
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.7), material)
    top.position.y = 0.48
    group.add(top)
    ;[-0.42, 0.42].forEach((x) => [-0.25, 0.25].forEach((z) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.48, 12), material)
      leg.position.set(x, 0.24, z)
      group.add(leg)
    }))
    return group
  }

  const loadSelectedArObject = () => {
    if (!placedObjectGroup || !gltfLoader) return
    if (placedObjectRoot) placedObjectGroup.remove(placedObjectRoot)
    placedObjectRoot = null
    objectMixer = null
    objectActions = []
    const applyObject = (object, animations = []) => {
      placedObjectRoot = object
      placedObjectRoot.name = `ar-placement-${selectedArObject.id || 'object'}`
      placedObjectRoot.traverse?.((child) => {
        child.castShadow = true
        child.receiveShadow = true
      })
      fitObjectToHeight(placedObjectRoot, selectedArObject.scale || 0.65)
      placedObjectGroup.add(placedObjectRoot)
      if (animations.length) {
        objectMixer = new THREE.AnimationMixer(placedObjectRoot)
        objectActions = animations.map((clip) => objectMixer.clipAction(clip))
        objectActions.forEach((action) => action.play())
      }
    }
    if (!selectedArObject.url) {
      applyObject(createFurniturePrimitive())
      return
    }
    gltfLoader.load(selectedArObject.url, (gltf) => applyObject(gltf.scene, gltf.animations), undefined, (error) => {
      console.warn('Unable to load admin AR object; using furniture fallback', error)
      applyObject(createFurniturePrimitive())
    })
  }

  const createPortal = (scene) => {
    const group = new THREE.Group()
    group.name = 'slam-ar-object-placement-root'
    group.visible = false
    group.userData.revealProgress = 0
    scene.add(group)

    const base = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.52, 96),
      new THREE.MeshBasicMaterial({color: 0x7ce0ff, transparent: true, opacity: 0.72, side: THREE.DoubleSide})
    )
    base.rotation.x = -Math.PI / 2
    group.add(base)
    const objectLight = new THREE.PointLight(0xffd76b, 1.5, 3)
    objectLight.position.set(0, 1.1, 0.2)
    group.add(objectLight)
    placedObjectGroup = group
  }

  const initXrScene = ({scene, renderer}) => {
    renderer.shadowMap.enabled = true
    renderer.outputColorSpace = THREE.SRGBColorSpace
    scene.add(new THREE.HemisphereLight(0xdcecff, 0x161927, 1.15))
    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.85)
    directionalLight.position.set(3, 6, 4)
    directionalLight.castShadow = true
    scene.add(directionalLight)

    portalWorld = new THREE.Group()
    portalWorld.name = 'editable-portal-world'
    portalWorld.visible = false
    scene.add(portalWorld)

    lumaSplats = new LumaSplatsThree({
      source: worldConfig.gaussianSplat.source,
      loadingAnimationEnabled: false,
      enableThreeShaderIntegration: false,
    })
    lumaSplats.name = 'editable-gaussian-splat-world'
    applyTransform(lumaSplats, worldConfig.gaussianSplat)
    portalWorld.add(lumaSplats)
    lumaSplats.onLoad = () => {
      lumaSplats.captureCubemap(renderer).then((capturedTexture) => { scene.environment = capturedTexture })
    }

    // Create 360 photosphere
    const createPhotosphere = (url, radius = 50) => {
      const geometry = new THREE.SphereGeometry(radius, 60, 40)
      const texture = new THREE.TextureLoader().load(url)
      texture.colorSpace = THREE.SRGBColorSpace
      const material = new THREE.MeshBasicMaterial({
        map: texture,
        side: THREE.BackSide,
        color: 0x4488ff,
      })
      const sphere = new THREE.Mesh(geometry, material)
      sphere.name = '360-photosphere'
      return sphere
    }

    // Add photosphere to portal world
    if (worldConfig.photosphere?.url) {
      photosphere = createPhotosphere(worldConfig.photosphere.url, worldConfig.photosphere.radius)
      applyTransform(photosphere, worldConfig.photosphere)
      portalWorld.add(photosphere)
    }

    // Create mesh floor for user walking (2 feet radius)
    const floorGeometry = new THREE.CircleGeometry(0.61, 32) // 2 feet = 0.61 meters
    const floorMaterial = new THREE.MeshStandardMaterial({
      color: 0x333333,
      roughness: 0.8,
      metalness: 0.2,
    })
    const floor = new THREE.Mesh(floorGeometry, floorMaterial)
    floor.name = 'portal-floor'
    floor.rotation.x = -Math.PI / 2
    floor.position.y = -0.01 // Slightly below to avoid z-fighting
    floor.receiveShadow = true
    floor.visible = false  // Start hidden, only show when inside
    portalWorld.add(floor)

    gltfLoader = new GLTFLoader()
    
    // Load photosphere with equirectangular texture
    if (worldConfig.photosphere?.url) {
      photosphere = createPhotosphere(worldConfig.photosphere.url, worldConfig.photosphere.radius)
      applyTransform(photosphere, worldConfig.photosphere)
      photosphere.visible = false  // Start hidden, only show when inside
      portalWorld.add(photosphere)
    }
    
    createPlacementMarker(scene)
    createPortal(scene)

    const planeGeometry = new THREE.PlaneGeometry(2000, 2000)
    planeGeometry.rotateX(-Math.PI / 2)
    const plane = new THREE.Mesh(planeGeometry, new THREE.ShadowMaterial({opacity: 0.42}))
    plane.receiveShadow = true
    scene.add(plane)
  }

  return {
    name: 'threejsinitscene',

    onStart: ({canvas}) => {
      const {scene, renderer} = XR8.Threejs.xrScene()
      initXrScene({scene, renderer})
      window.setTimeout(() => setPlacementPointFromScreen(), 400)
      dispatchTrackingStatus()

      const capturePortalPhoto = () => {
        window.requestAnimationFrame(() => {
          canvas.toBlob((blob) => {
            if (!blob) {
              window.dispatchEvent(new CustomEvent('portal-photo-captured', {
                detail: {message: 'Unable to capture this device canvas. Please try again.'},
              }))
              return
            }
            const previousUrl = window.__portalPhotoObjectUrl
            if (previousUrl) URL.revokeObjectURL(previousUrl)
            const url = URL.createObjectURL(blob)
            window.__portalPhotoObjectUrl = url
            window.dispatchEvent(new CustomEvent('portal-photo-captured', {
              detail: {
                url,
                filename: `ar-object-placement-${new Date().toISOString().replace(/[:.]/g, '-')}.png`,
              },
            }))
          }, 'image/png')
        })
      }

      let activeTouchMode = 'none'
      let dragLastX = 0
      let dragLastY = 0
      let dragTotalMovement = 0

      canvas.addEventListener('touchmove', (event) => {
        event.preventDefault()
        if (event.touches.length !== 1 || !portalRaised || !placedObjectGroup) return
        activeTouchMode = 'drag'
        const touch = event.touches[0]
        const deltaX = touch.clientX - dragLastX
        const deltaY = touch.clientY - dragLastY
        dragLastX = touch.clientX
        dragLastY = touch.clientY
        dragTotalMovement += Math.hypot(deltaX, deltaY)
        const {camera} = XR8.Threejs.xrScene()
        dragRight.set(1, 0, 0).applyQuaternion(camera.quaternion)
        dragForward.set(0, 0, -1).applyQuaternion(camera.quaternion)
        dragRight.y = 0
        dragForward.y = 0
        dragRight.normalize()
        dragForward.normalize()
        placedObjectGroup.position.addScaledVector(dragRight, deltaX * PORTAL_DRAG_SENSITIVITY)
        placedObjectGroup.position.addScaledVector(dragForward, -deltaY * PORTAL_DRAG_SENSITIVITY)
        placedObjectGroup.position.y = 0
      }, {passive: false})

      canvas.addEventListener('touchstart', (event) => {
        if (event.touches.length !== 1) return
        activeTouchMode = 'drag'
        dragLastX = event.touches[0].clientX
        dragLastY = event.touches[0].clientY
        dragTotalMovement = 0
      }, true)

      canvas.addEventListener('touchend', (event) => {
        if (event.touches.length === 0 && activeTouchMode === 'drag' && dragTotalMovement < MAX_TAP_MOVEMENT) {
          const changed = event.changedTouches?.[0]
          if (changed) setPlacementPointFromScreen(changed.clientX, changed.clientY)
        }
        if (event.touches.length === 0) activeTouchMode = 'none'
      })

      window.addEventListener('portal-open-request', raisePortalAtSelectedPoint)
      window.addEventListener('ar-object-select', (event) => {
        if (event.detail?.object) {
          selectedArObject = event.detail.object
          if (portalRaised) loadSelectedArObject()
          updatePlacementUi(portalRaised ? 'opened' : 'ready', `${selectedArObject.name || 'AR object'} selected for ground placement.`)
        }
      })
      window.addEventListener('portal-photo-capture-request', capturePortalPhoto)
      window.addEventListener('portal-recenter-request', () => {
        portalRaised = false
        if (placedObjectGroup) placedObjectGroup.visible = false
        if (marker) marker.visible = true
        setPlacementPointFromScreen()
        updatePlacementUi('ready', 'Choose a new floor point, then tap Place Object.')
      })

      window.addEventListener('portal-editor-update', (event) => {
        const {target, transform, url} = event.detail
        if (!worldConfig[target]) return
        if (transform) worldConfig[target] = {...worldConfig[target], ...transform}
        if (target === 'gaussianSplat') applyTransform(lumaSplats, worldConfig.gaussianSplat)
        if (target === 'photosphere') {
          if (url !== undefined) worldConfig.photosphere.url = url
          if (photosphere) applyTransform(photosphere, worldConfig.photosphere)
          if (worldConfig.photosphere?.url && !photosphere) {
            photosphere = createPhotosphere(worldConfig.photosphere.url, worldConfig.photosphere.radius)
            applyTransform(photosphere, worldConfig.photosphere)
            portalWorld.add(photosphere)
          }
        }
        if (target === 'photosphere') {
          if (url !== undefined) worldConfig.photosphere.url = url
          if (photosphere) applyTransform(photosphere, worldConfig.photosphere)
          if (worldConfig.photosphere?.url && !photosphere) {
            photosphere = createPhotosphere(worldConfig.photosphere.url, worldConfig.photosphere.radius)
            applyTransform(photosphere, worldConfig.photosphere)
            portalWorld.add(photosphere)
          }
        }
      })
    },

    onUpdate: () => {
      const delta = clock.getDelta()
      const elapsed = clock.elapsedTime
      const {camera} = XR8.Threejs.xrScene()
      if (marker?.visible) {
        markerPulse.scale.setScalar(1 + Math.sin(elapsed * 3.8) * 0.16)
        marker.rotation.y += delta * 0.8
      }
      if (!placedObjectGroup) return
      if (!hasSmoothedCameraPosition) {
        smoothedCameraPosition.copy(camera.position)
        hasSmoothedCameraPosition = true
      } else {
        // Improved smoothing with adaptive lerp factor
        const lerpFactor = delta * 8 // Adaptive smoothing based on frame rate
        smoothedCameraPosition.lerp(camera.position, Math.min(lerpFactor, 0.5))
      }

      if (portalRaised) {
        placedObjectGroup.userData.revealProgress += (1 - placedObjectGroup.userData.revealProgress) * 0.08
        placedObjectGroup.position.y = THREE.MathUtils.lerp(-OBJECT_REVEAL_HEIGHT_METERS, 0, placedObjectGroup.userData.revealProgress)
      }

      if (objectMixer) objectMixer.update(delta)
      placedObjectGroup.worldToLocal(cameraPortalPosition.copy(smoothedCameraPosition))
      const shouldBeInsidePortal = false

      if (shouldBeInsidePortal !== isInsidePortal) {
        isInsidePortal = shouldBeInsidePortal
        window.dispatchEvent(new CustomEvent('portal-entry-change', {detail: {isInsidePortal}}))
        if (isInsidePortal) playPortalEntrySound()
      }

      // Hide portal door when user is inside
      placedObjectGroup.visible = portalRaised

    },
  }
}
