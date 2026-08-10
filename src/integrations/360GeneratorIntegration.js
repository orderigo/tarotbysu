/**
 * 360 Generator Integration
 * Integrates 360 image generation into the existing app
 * Adds buttons to both Tour Mode menu (Option A) and Profile (Option B)
 */

import { create360GeneratorModal, add360GeneratorStyles } from '../components/360Generator.js';
import { createProfileModal, addProfileStyles } from '../components/Profile.js';

/**
 * Initialize 360 Generator Integration
 * @param {Object} options - Configuration options
 * @param {Function} options.getUserId - Function to get current user ID
 * @param {Function} options.onImageGenerated - Callback when image is generated
 * @param {Function} options.onLocationSelected - Callback when location is selected from My Locations
 * @returns {Object} Integration control methods
 */
export function init360GeneratorIntegration(options = {}) {
  const {
    getUserId = () => null,
    onImageGenerated = () => {},
    onLocationSelected = () => {}
  } = options;

  // Add styles
  add360GeneratorStyles();
  addProfileStyles();

  // Create modal instances
  const generatorModal = create360GeneratorModal({
    userId: getUserId(),
    onComplete: (result) => {
      onImageGenerated(result);
    }
  });

  const profileModal = createProfileModal({
    userId: getUserId(),
    onSelectLocation: (location) => {
      onLocationSelected(location);
    },
    onClose: () => {
      // Refresh user ID when profile closes (in case of login/logout)
      generatorModal.userId = getUserId();
    }
  });

  // Store references for later use
  const integration = {
    generatorModal,
    profileModal,
    getUserId,
    setUserId: (userId) => {
      generatorModal.userId = userId;
      profileModal.userId = userId;
    }
  };

  /**
   * Add Generate 360 button to Tour Mode menu (Option A)
   * @param {HTMLElement} tourOverlay - The tour mode overlay element
   */
  function addGenerateButtonToTourMode(tourOverlay) {
    if (!tourOverlay) {
      console.warn('Tour overlay not found, cannot add Generate button');
      return;
    }

    // Find the actions container
    const actionsContainer = tourOverlay.querySelector('.tour360__actions');
    if (!actionsContainer) {
      console.warn('Tour actions container not found');
      return;
    }

    // Check if button already exists
    if (actionsContainer.querySelector('[data-generate-360]')) {
      return; // Already added
    }

    // Add Generate 360 button
    const generateBtn = document.createElement('button');
    generateBtn.type = 'button';
    generateBtn.className = 'tour360__btn';
    generateBtn.textContent = 'Generate 360 Image';
    generateBtn.dataset.generate360 = 'true';
    
    // Style the button to match existing buttons
    generateBtn.style.marginLeft = '0.5rem';
    
    // Add click handler
    generateBtn.addEventListener('click', () => {
      const userId = getUserId();
      if (!userId) {
        alert('Please log in to generate 360 images');
        return;
      }
      generatorModal.open();
    });

    // Insert after Capture button
    const captureBtn = actionsContainer.querySelector('[data-capture]');
    if (captureBtn) {
      captureBtn.after(generateBtn);
    } else {
      actionsContainer.appendChild(generateBtn);
    }

    console.log('Added Generate 360 button to Tour Mode menu');
  }

  /**
   * Update Profile button to use enhanced Profile Modal (Option B)
   * @param {HTMLElement} tourOverlay - The tour mode overlay element
   */
  function enhanceProfileButton(tourOverlay) {
    if (!tourOverlay) {
      console.warn('Tour overlay not found, cannot enhance Profile button');
      return;
    }

    // Find the profile button
    const profileBtn = tourOverlay.querySelector('[data-auth-open="profile"]');
    if (!profileBtn) {
      console.warn('Profile button not found');
      return;
    }

    // Store original click handler
    const originalClick = profileBtn.onclick;
    
    // Replace with our enhanced handler
    profileBtn.addEventListener('click', (e) => {
      const userId = getUserId();
      if (!userId) {
        alert('Please log in to access your profile');
        return;
      }
      
      // Prevent default if it exists
      if (originalClick) {
        e.preventDefault();
        e.stopPropagation();
      }
      
      // Open our enhanced profile modal
      profileModal.open();
    });

    console.log('Enhanced Profile button with My Locations');
  }

  /**
   * Add Generate New button to Profile Modal
   * This enables Option B: Generate from Profile -> My Locations
   */
  function addGenerateToProfile() {
    // This is already handled in the Profile component
    // The Profile modal has a "Generate New" concept via the 360 Generator
    // Users can access generation from Profile by using the generator modal
    
    // We'll modify the Profile component to include a Generate button
    const originalOpen = profileModal.open;
    profileModal.open = function() {
      // Call original open
      originalOpen.call(this);
      
      // Add Generate New button to Profile modal
      const modal = document.querySelector('.profile-modal-content');
      if (modal) {
        const footer = modal.querySelector('.profile-footer');
        if (footer) {
          // Check if button already exists
          if (!footer.querySelector('[data-generate-new]')) {
            const generateBtn = document.createElement('button');
            generateBtn.type = 'button';
            generateBtn.className = 'profile-btn profile-btn--generate';
            generateBtn.textContent = 'Generate New 360 Image';
            generateBtn.dataset.generateNew = 'true';
            generateBtn.style.marginRight = '0.5rem';
            
            generateBtn.addEventListener('click', () => {
              const userId = getUserId();
              if (!userId) {
                alert('Please log in to generate 360 images');
                return;
              }
              generatorModal.open();
            });

            // Insert before Sign Out button
            const signOutBtn = footer.querySelector('[data-signout]');
            if (signOutBtn) {
              signOutBtn.before(generateBtn);
            } else {
              footer.appendChild(generateBtn);
            }
          }
        }
      }
    };
  }

  /**
   * Initialize integration with existing tour mode
   * Call this after start360TourMode() is called
   */
  function initWithTourMode() {
    // Wait for tour mode to be ready
    const checkTourMode = setInterval(() => {
      const overlay = document.querySelector('.tour360');
      if (overlay) {
        clearInterval(checkTourMode);
        
        // Add Generate button to Tour Mode (Option A)
        addGenerateButtonToTourMode(overlay);
        
        // Enhance Profile button (Option B)
        enhanceProfileButton(overlay);
        
        // Add Generate button to Profile
        addGenerateToProfile();
        
        console.log('360 Generator Integration initialized');
      }
    }, 100);
  }

  /**
   * Load 360 image into the viewer
   * @param {string} imageUrl - URL of the 360 image
   * @param {Object} options - Loading options
   */
  function load360Image(imageUrl, options = {}) {
    const { onLoad = () => {}, onError = () => {} } = options;
    
    // Find the sphere in the scene
    const sphere = document.querySelector('.tour360__canvas')?.nextElementSibling?.scene?.children?.[0];
    
    // Alternative: Find via THREE.js scene traversal
    if (window.scene && window.scene.children) {
      const sphereMesh = window.scene.children.find(child => child.type === 'Mesh' && child.geometry?.type === 'SphereGeometry');
      if (sphereMesh) {
        const textureLoader = new THREE.TextureLoader();
        textureLoader.load(imageUrl, (texture) => {
          texture.colorSpace = THREE.SRGBColorSpace;
          sphereMesh.material.map = texture;
          sphereMesh.material.needsUpdate = true;
          onLoad();
        }, undefined, (error) => {
          console.error('Error loading 360 image:', error);
          onError(error);
        });
        return;
      }
    }
    
    // Fallback: Try to find via canvas
    const canvas = document.querySelector('.tour360__canvas');
    if (canvas) {
      const renderer = canvas.__threejs_renderer;
      if (renderer) {
        const scene = renderer.scene;
        if (scene) {
          const sphereMesh = scene.children.find(child => child.type === 'Mesh');
          if (sphereMesh) {
            const textureLoader = new THREE.TextureLoader();
            textureLoader.load(imageUrl, (texture) => {
              texture.colorSpace = THREE.SRGBColorSpace;
              sphereMesh.material.map = texture;
              sphereMesh.material.needsUpdate = true;
              onLoad();
            }, undefined, (error) => {
              console.error('Error loading 360 image:', error);
              onError(error);
            });
            return;
          }
        }
      }
    }
    
    console.warn('Could not find 360 sphere to load image into');
    onError(new Error('360 viewer not found'));
  }

  // Add load360Image to integration
  integration.load360Image = load360Image;

  return {
    ...integration,
    initWithTourMode,
    addGenerateButtonToTourMode,
    enhanceProfileButton,
    addGenerateToProfile,
    load360Image
  };
}

/**
 * Auto-initialize when DOM is ready
 * This will automatically integrate with existing tour mode
 */
function autoInit() {
  // Check if we're in tour mode
  if (document.querySelector('.tour360')) {
    const integration = init360GeneratorIntegration({
      getUserId: () => {
        // Try to get user from existing auth
        if (window.authModal?.getSession?.()) {
          return window.authModal.getSession()?.user?.id;
        }
        return null;
      },
      onImageGenerated: (result) => {
        console.log('Image generated:', result.imageUrl);
        // Try to load into viewer
        integration.load360Image(result.imageUrl);
      },
      onLocationSelected: (location) => {
        console.log('Location selected:', location.imageUrl);
        integration.load360Image(location.imageUrl);
      }
    });
    
    // Initialize with tour mode
    integration.initWithTourMode();
    
    // Store globally for access
    window._360GeneratorIntegration = integration;
  }
}

// Auto-initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', autoInit);
} else {
  autoInit();
}

export default init360GeneratorIntegration;
