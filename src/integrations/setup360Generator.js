/**
 * Setup 360 Generator Integration
 * This file connects the 360 generator components to the existing app
 * Add this import to your app.js to enable both Option A and Option B
 */

import { create360GeneratorModal, add360GeneratorStyles } from '../components/360Generator.js';
import { createProfileModal, addProfileStyles } from '../components/Profile.js';

/**
 * Initialize 360 Generator in the existing app
 * Call this after your app initialization
 * @param {Object} options - Configuration options
 * @param {Function} options.getSession - Function to get current Supabase session
 * @param {HTMLElement} options.tourOverlay - The tour mode overlay element (optional)
 */
export function setup360Generator(options = {}) {
  const { getSession = () => null, tourOverlay = null } = options;

  // Add CSS styles
  add360GeneratorStyles();
  addProfileStyles();

  // Create modal instances
  const generatorModal = create360GeneratorModal({
    userId: () => getSession()?.user?.id || null,
    onComplete: (result) => {
      console.log('360 Image generated:', result.imageUrl);
      // Try to load into the current 360 viewer
      loadImageIntoViewer(result.imageUrl, result);
    },
    onWorldComplete: (world) => {
      console.log('3D world generated:', world.worldUrl);
      loadWorldIntoViewer(world);
    },
    onError: (error) => {
      console.error('Generation error:', error);
      alert('Error generating 360 image: ' + (error.message || error));
    }
  });

  const profileModal = createProfileModal({
    userId: () => getSession()?.user?.id || null,
    onSelectLocation: (location) => {
      console.log('Loading saved location:', location.imageUrl);
      loadImageIntoViewer(location.imageUrl, location);
    },
    onClose: () => {
      // Refresh modals when profile closes
    },
    onGenerateNew: () => {
      // This is called when user clicks "Generate New" in Profile
      generatorModal.open();
    }
  });

  /**
   * Load image into the 360 viewer
   * @param {string} imageUrl - URL of the 360 image
   */
  function loadImageIntoViewer(imageUrl, panoramaData = {}) {
    try {
      if (typeof window.loadLayeredPanorama === 'function') {
        window.loadLayeredPanorama({
          imageUrl,
          layeredPanorama: panoramaData.layeredPanorama || panoramaData.metadata?.layered_panorama || panoramaData.savedLocation?.metadata?.layered_panorama,
          locationPrompt: panoramaData.location || panoramaData.locationPrompt || panoramaData.prompt || panoramaData.savedLocation?.location_name || panoramaData.metadata?.prompt,
          prompt: panoramaData.prompt,
          savedLocation: panoramaData.savedLocation,
          metadata: panoramaData.metadata
        });
        return;
      }

      // Method 1: Try to find the sphere directly
      const sphere = document.querySelector('.tour360 canvas')?.nextElementSibling?.scene?.children?.[0];
      
      if (sphere && sphere.material && sphere.material.map) {
        const textureLoader = new THREE.TextureLoader();
        textureLoader.load(imageUrl, (texture) => {
          texture.colorSpace = THREE.SRGBColorSpace;
          sphere.material.map = texture;
          sphere.material.needsUpdate = true;
          console.log('Loaded 360 image into viewer');
        });
        return;
      }

      // Method 2: Try to access through window object
      if (window.sphere && window.THREE) {
        const textureLoader = new THREE.TextureLoader();
        textureLoader.load(imageUrl, (texture) => {
          texture.colorSpace = THREE.SRGBColorSpace;
          window.sphere.material.map = texture;
          window.sphere.material.needsUpdate = true;
          console.log('Loaded 360 image into viewer (method 2)');
        });
        return;
      }

      // Method 3: Try to find by class name
      const canvas = document.querySelector('.tour360__canvas');
      if (canvas) {
        // Find the renderer and scene
        const renderer = canvas.__threejs_renderer;
        if (renderer && renderer.scene) {
          const sphereMesh = renderer.scene.children.find(
            child => child.type === 'Mesh' && child.geometry?.type === 'SphereGeometry'
          );
          if (sphereMesh) {
            const textureLoader = new THREE.TextureLoader();
            textureLoader.load(imageUrl, (texture) => {
              texture.colorSpace = THREE.SRGBColorSpace;
              sphereMesh.material.map = texture;
              sphereMesh.material.needsUpdate = true;
              console.log('Loaded 360 image into viewer (method 3)');
            });
            return;
          }
        }
      }

      console.warn('Could not find 360 sphere to load image into. Make sure you are in 360 Tour Mode.');
      alert('Please enter 360 Tour Mode first to load the generated image.');
      
    } catch (error) {
      console.error('Error loading image into viewer:', error);
      alert('Error loading image: ' + error.message);
    }
  }


  /**
   * Load a generated world into the active 360 tour. Full panorama scenes are
   * applied as an immersive photosphere; TripoSplat PLY output is rendered as an
   * object-focused point-cloud overlay; SPLAT output is advertised as a link.
   * @param {Object} world - TripoSplat generation result
   */
  function loadWorldIntoViewer(world = {}) {
    const worldUrl = world.worldUrl || world.outputs?.find((item) => typeof item === 'string');
    if (!worldUrl && world.sceneType !== 'panorama_scene') {
      alert('3D world output URL was not returned.');
      return;
    }

    if (typeof window.loadTripoSplatWorld === 'function') {
      window.loadTripoSplatWorld({ ...world, worldUrl });
      return;
    }

    const link = document.createElement('a');
    link.href = worldUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
  }

  /**
   * Add Generate button to Tour Mode menu (Option A)
   */
  function addGenerateButtonToTourMode() {
    const checkInterval = setInterval(() => {
      const overlay = document.querySelector('.tour360');
      if (overlay) {
        clearInterval(checkInterval);
        
        const actions = overlay.querySelector('.tour360__actions');
        if (!actions) return;

        const attachGenerateHandler = (btn) => {
          if (!btn || btn.dataset.generate360Ready === 'true') return;
          btn.dataset.generate360Ready = 'true';
          btn.addEventListener('click', () => {
            generatorModal.open();
          });
        };

        let btn = actions.querySelector('[data-generate-360]');
        if (!btn) {
          btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'tour360__btn';
          btn.textContent = 'Generate 360 Image';
          btn.dataset.generate360 = 'true';
          btn.style.marginLeft = '0.5rem';

          // Insert after Capture button
          const captureBtn = actions.querySelector('[data-capture]');
          if (captureBtn) {
            captureBtn.after(btn);
          } else {
            actions.appendChild(btn);
          }

          console.log('Added Generate 360 Image button to Tour Mode');
        }

        attachGenerateHandler(btn);
      }
    }, 100);
  }

  /**
   * Enhance Profile button to use our modal (Option B)
   */
  function enhanceProfileButton() {
    const checkInterval = setInterval(() => {
      const overlay = document.querySelector('.tour360');
      if (overlay) {
        clearInterval(checkInterval);
        
        const profileBtn = overlay.querySelector('[data-auth-open="profile"]');
        if (profileBtn) {
          const menuList = overlay.querySelector('.tour360__menu-list');

          profileBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopImmediatePropagation();
            menuList.hidden = true;

            const userId = getSession()?.user?.id;
            if (!userId) {
              alert('Please log in to access your profile');
              return;
            }

            profileModal.open();
          }, true);
          
          console.log('Enhanced Profile button with My Locations');
        }
      }
    }, 100);
  }

  // Initialize both options
  addGenerateButtonToTourMode();
  enhanceProfileButton();

  // Return public methods
  return {
    generatorModal,
    profileModal,
    loadImageIntoViewer,
    loadWorldIntoViewer,
    getSession: () => getSession()
  };
}

// Auto-initialize if this module is imported
export default setup360Generator;
