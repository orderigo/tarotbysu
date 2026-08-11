/**
 * 360 Image Generator Component
 * Handles the UI and workflow for generating 360 panoramic images
 * from text descriptions using CometAPI and Cloudinary
 */

import { generate360Image, generate360WorldFromImage, getMyLocations } from '../services/360ImageService.js';

/**
 * Create the 360 generation modal UI
 * @param {Object} options - Configuration options
 * @param {Function} options.onGenerate - Callback when generation starts
 * @param {Function} options.onComplete - Callback when generation completes
 * @param {Function} options.onError - Callback on error
 * @param {string} options.userId - Current user ID
 * @returns {Object} Modal control methods
 */
export function create360GeneratorModal(options = {}) {
  const {
    onGenerate = () => {},
    onComplete = () => {},
    onError = () => {},
    onWorldComplete = () => {},
    userId = null
  } = options;

  const getUserId = () => (typeof userId === 'function' ? userId() : userId);

  let modal = null;
  let statusElement = null;
  let resultElement = null;
  let locationsList = null;

  /**
   * Generate 360 image from user input
   */
  async function handleGenerate() {
    const input = modal.querySelector('[data-360-input]');
    const location = input.value.trim();
    const resolvedUserId = getUserId();

    if (!resolvedUserId) {
      showStatus('Please log in before generating a 360 panorama.', 'error');
      return;
    }

    if (!location) {
      showStatus('Please enter a location description', 'error');
      return;
    }

    showStatus('Generating detailed prompt...', 'loading');
    onGenerate({ location });

    try {
      // Disable input during generation
      input.disabled = true;
      modal.querySelector('[data-360-generate]').disabled = true;

      const result = await generate360Image(location, resolvedUserId);
      
      if (result.success) {
        showStatus('360 image generated successfully!', 'success');
        showResult(result);
        onComplete(result);
        
        // Refresh locations list
        await loadMyLocations();
      } else {
        showStatus(result.error || 'Generation failed', 'error');
        onError(result);
      }
    } catch (error) {
      showStatus(error.message || 'An error occurred', 'error');
      onError(error);
    } finally {
      input.disabled = false;
      modal.querySelector('[data-360-generate]').disabled = false;
    }
  }


  async function handleGenerateWorld(result) {
    const resolvedUserId = getUserId();
    if (!resolvedUserId) {
      showStatus('Please log in before generating a 3D world.', 'error');
      return;
    }

    const imageUrl = result?.imageUrl;
    if (!imageUrl) {
      showStatus('Generate or select a 360 panorama first.', 'error');
      return;
    }

    const worldButton = resultElement?.querySelector('[data-generate-world]');
    if (worldButton) worldButton.disabled = true;
    showStatus('Preparing this 360 panorama as an immersive scene world...', 'loading');

    try {
      const world = await generate360WorldFromImage(imageUrl, resolvedUserId, {
        locationId: result.savedLocation?.id || result.id || null,
        outputFormat: 'ply'
      });

      if (!world.success) {
        showStatus(world.error || '3D world generation failed', 'error');
        onError(world);
        return;
      }

      showStatus(world.sceneType === 'panorama_scene' ? '360 scene world ready. Loading it into Tour Mode...' : '3D world generated. Loading it into Tour Mode...', 'success');
      onWorldComplete({...world, sourcePanorama: result});
      closeModal();
    } catch (error) {
      showStatus(error.message || '3D world generation failed', 'error');
      onError(error);
    } finally {
      if (worldButton) worldButton.disabled = false;
    }
  }

  /**
   * Load and display user's saved locations
   */
  async function loadMyLocations() {
    const resolvedUserId = getUserId();
    if (!resolvedUserId) {
      locationsList.innerHTML = '<p>Please log in to view your saved locations.</p>';
      return;
    }

    try {
      const locations = await getMyLocations(resolvedUserId);
      
      if (locations.length === 0) {
        locationsList.innerHTML = '<p>No saved locations yet. Generate your first 360 panorama!</p>';
        return;
      }

      locationsList.innerHTML = `
        <h3>My Saved Locations</h3>
        <div class="generator360-locations-grid">
          ${locations.map(loc => `
            <div class="generator360-location-card" data-location-id="${loc.id}">
              <img src="${loc.image_url}" alt="${loc.location_name}" loading="lazy">
              <div class="generator360-location-info">
                <h4>${loc.location_name}</h4>
                <p>${loc.era || 'No era specified'}</p>
                <small>${new Date(loc.generated_at).toLocaleDateString()}</small>
              </div>
              <button class="generator360-location-use" data-location-id="${loc.id}" data-url="${loc.image_url}">Use</button>
            </div>
          `).join('')}
        </div>
      `;

      // Add event listeners to "Use" buttons
      locationsList.querySelectorAll('.generator360-location-use').forEach(btn => {
        btn.addEventListener('click', () => {
          const url = btn.dataset.url;
          const location = locations.find((item) => item.id === btn.dataset.locationId);
          onComplete({ imageUrl: url, fromSaved: true, metadata: location?.metadata || null, layeredPanorama: location?.metadata?.layered_panorama || null, savedLocation: location });
          closeModal();
        });
      });
    } catch (error) {
      console.error('Error loading locations:', error);
      locationsList.innerHTML = '<p>Error loading saved locations.</p>';
    }
  }

  /**
   * Show generation result
   */
  function showResult(result) {
    resultElement.hidden = false;
    resultElement.innerHTML = `
      <div class="generator360-result">
        <h3>Generated 360 Panorama</h3>
        <img src="${result.imageUrl}" alt="Generated 360 image" class="generator360-result-image">
        <div class="generator360-result-actions">
          <button class="generator360-btn generator360-btn--primary" data-use-image="${result.imageUrl}">Use This Image</button>
          <button class="generator360-btn generator360-btn--world" type="button" data-generate-world>Generate 3D World</button>
          <button class="generator360-btn" data-copy-url="${result.imageUrl}">Copy URL</button>
        </div>
        <details class="generator360-prompt-details">
          <summary>View Generation Prompt</summary>
          <pre>${result.prompt}</pre>
        </details>
      </div>
    `;

    // Add event listeners
    resultElement.querySelector('[data-use-image]')?.addEventListener('click', () => {
      onComplete(result);
      closeModal();
    });

    resultElement.querySelector('[data-generate-world]')?.addEventListener('click', () => handleGenerateWorld(result));

    resultElement.querySelector('[data-copy-url]')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(result.imageUrl);
        showStatus('URL copied to clipboard!', 'success');
      } catch (error) {
        showStatus('Failed to copy URL', 'error');
      }
    });
  }

  /**
   * Show status message
   */
  function showStatus(message, type = 'info') {
    if (statusElement) {
      statusElement.textContent = message;
      statusElement.className = `generator360-status generator360-status--${type}`;
    }
  }

  /**
   * Open the modal
   */
  function open() {
    if (modal) return;

    modal = document.createElement('div');
    modal.className = 'generator360-modal';
    modal.innerHTML = `
      <div class="generator360-modal-backdrop" data-close-modal></div>
      <div class="generator360-modal-content" role="dialog" aria-modal="true" aria-labelledby="generator360-modal-title">
        <button class="generator360-modal-close" type="button" aria-label="Close" data-close-modal>&times;</button>
        <p class="generator360-eyebrow">360 Tour Mode</p>
        <h2 id="generator360-modal-title">Generate 360 Panorama</h2>
        <p class="generator360-lead">Describe a place or historical era, then save and load it into the active 360 tour.</p>
        
        <div class="generator360-input-section">
          <label for="360-location-input">
            Describe the location you want to generate:
            <span class="generator360-hint">(e.g., "1885 မန်းလေးမြို့", "Ancient Bagan temples", "Colonial Yangon street")</span>
          </label>
          <input 
            id="360-location-input" 
            type="text" 
            data-360-input 
            placeholder="Enter location description..."
            autocomplete="off"
          >
          <button type="button" class="generator360-btn generator360-btn--primary" data-360-generate>
            Generate 360 Image
          </button>
          <div class="generator360-status" data-generator360-status></div>
        </div>

        <div class="generator360-result-section" data-generator360-result hidden></div>
        
        <div class="generator360-locations-section">
          <h3>My Locations</h3>
          <div class="generator360-locations-list" data-360-locations>
            <p>Loading saved locations...</p>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
    
    // Get elements
    statusElement = modal.querySelector('[data-generator360-status]');
    resultElement = modal.querySelector('[data-generator360-result]');
    locationsList = modal.querySelector('[data-360-locations]');

    // Add event listeners
    modal.querySelectorAll('[data-close-modal]').forEach(el => {
      el.addEventListener('click', closeModal);
    });

    modal.querySelector('[data-360-generate]').addEventListener('click', handleGenerate);
    
    modal.querySelector('[data-360-input]').addEventListener('keypress', (e) => {
      if (e.key === 'Enter') handleGenerate();
    });

    // Load saved locations
    loadMyLocations();

    // Focus input
    modal.querySelector('[data-360-input]').focus();
  }

  /**
   * Close the modal
   */
  function closeModal() {
    if (!modal) return;
    modal.remove();
    modal = null;
    statusElement = null;
    resultElement = null;
    locationsList = null;
  }

  /**
   * Check if modal is open
   */
  function isOpen() {
    return modal !== null;
  }

  return {
    open,
    close: closeModal,
    isOpen,
    generate: handleGenerate
  };
}

/**
 * Create a button to trigger 360 generation
 * @param {Object} options - Button options
 * @returns {HTMLElement} Button element
 */
export function create360GenerateButton(options = {}) {
  const {
    text = 'Generate 360 Image',
    className = 'generator360-generate-btn',
    onClick = () => {}
  } = options;

  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = text;
  button.addEventListener('click', onClick);
  
  return button;
}

/**
 * Add CSS styles for the 360 generator
 */
export function add360GeneratorStyles() {
  if (document.getElementById('generator360-styles')) return;

  const style = document.createElement('style');
  style.id = 'generator360-styles';
  style.textContent = `
    /* 360 Generator Modal Styles */
    .generator360-modal {
      position: fixed;
      inset: 0;
      z-index: 10000;
      display: flex;
      align-items: center;
      justify-content: center;
      box-sizing: border-box;
      padding: max(12px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) max(12px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left));
      background: rgba(2, 6, 23, 0.72);
      backdrop-filter: blur(10px);
      overflow: hidden;
    }

    .generator360-modal *,
    .generator360-modal *::before,
    .generator360-modal *::after {
      box-sizing: border-box;
    }

    .generator360-modal-backdrop {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      cursor: pointer;
    }

    .generator360-modal-content {
      position: relative;
      background: linear-gradient(135deg, rgba(2, 6, 23, 0.94), rgba(15, 23, 42, 0.86));
      color: #fff;
      padding: clamp(1rem, 4vw, 2rem);
      border-radius: 24px;
      width: min(720px, 100%);
      max-width: 100%;
      max-height: min(90dvh, 820px);
      overflow-y: auto;
      overscroll-behavior: contain;
      -webkit-overflow-scrolling: touch;
      border: 1px solid rgba(124, 224, 255, 0.28);
      box-shadow: 0 30px 90px rgba(0, 0, 0, 0.52), inset 0 0 40px rgba(124, 224, 255, 0.08);
    }

    .generator360-modal-close {
      position: absolute;
      top: 1rem;
      right: 1rem;
      background: rgba(124, 224, 255, 0.12);
      border: 1px solid rgba(255, 255, 255, 0.22);
      border-radius: 50%;
      color: #eafdff;
      font-size: 2rem;
      cursor: pointer;
      padding: 0.5rem;
      line-height: 1;
    }

    .generator360-modal-close:hover {
      color: #ff6b6b;
    }


    .generator360-eyebrow,
    .generator360-lead {
      margin: 0 0 0.75rem;
    }

    .generator360-eyebrow {
      color: #8fffc4;
      font-size: 0.74rem;
      font-weight: 950;
      letter-spacing: 0.16em;
      text-transform: uppercase;
    }

    .generator360-lead {
      color: #d9e6ff;
      line-height: 1.5;
    }

    .generator360-modal-content h2 {
      margin: 0 0 1.5rem;
      padding-right: 3rem;
      font-size: clamp(1.25rem, 5vw, 1.5rem);
      color: #f7fbff;
      line-height: 1.2;
    }

    .generator360-modal-content h3 {
      margin: 1.5rem 0 1rem;
      font-size: 1.2rem;
      color: #8fffc4;
    }

    .generator360-input-section {
      margin-bottom: 2rem;
    }

    .generator360-input-section label {
      display: block;
      margin-bottom: 0.5rem;
      font-size: 0.9rem;
      color: #a0a0a0;
    }

    .generator360-hint {
      display: block;
      font-size: 0.8rem;
      color: #666;
      margin-top: 0.25rem;
    }

    .generator360-input-section input {
      display: block;
      width: 100%;
      min-width: 0;
      padding: 0.75rem 1rem;
      border: 1px solid rgba(124, 224, 255, 0.28);
      border-radius: 14px;
      background: rgba(2, 6, 23, 0.72);
      color: #fff;
      font-size: 1rem;
      margin-bottom: 1rem;
    }

    .generator360-input-section input:focus {
      outline: none;
      border-color: #7ce0ff;
      box-shadow: 0 0 0 3px rgba(124, 224, 255, 0.16);
    }

    .generator360-input-section input::placeholder {
      color: #666;
    }

    .generator360-btn {
      padding: 0.75rem 1.5rem;
      border: none;
      border-radius: 8px;
      font-size: 1rem;
      cursor: pointer;
      transition: all 0.2s ease;
      font-weight: 600;
    }

    .generator360-btn--primary {
      background: linear-gradient(135deg, #8fffc4, #7ce0ff);
      color: #02111f;
    }

    .generator360-btn--world {
      color: #fff7ed;
      background: linear-gradient(135deg, #915cff, #ff5fa2 48%, #ffb04f);
      box-shadow: 0 0 24px rgba(255, 95, 162, 0.3);
    }

    .generator360-btn--primary:hover {
      transform: translateY(-2px);
      box-shadow: 0 0 26px rgba(124, 224, 255, 0.36);
    }

    .generator360-btn:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }

    .generator360-status {
      margin-top: 1rem;
      padding: 0.75rem 1rem;
      border-radius: 8px;
      font-size: 0.9rem;
    }

    .generator360-status--info {
      background: #16213e;
      color: #a0a0a0;
    }

    .generator360-status--loading {
      background: #16213e;
      color: #ffd166;
    }

    .generator360-status--success {
      background: rgba(143, 255, 196, 0.18);
      color: #8fffc4;
      border: 1px solid rgba(143, 255, 196, 0.32);
    }

    .generator360-status--error {
      background: rgba(255, 107, 107, 0.18);
      color: #ffb4b4;
      border: 1px solid rgba(255, 107, 107, 0.32);
    }

    .generator360-result {
      margin-top: 1.5rem;
      padding: 1.5rem;
      background: #16213e;
      border-radius: 24px;
    }

    .generator360-result-image {
      width: 100%;
      max-height: 300px;
      object-fit: contain;
      border-radius: 8px;
      margin-bottom: 1rem;
      background: #000;
    }

    .generator360-result-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 1rem;
      margin-bottom: 1rem;
    }

    .generator360-prompt-details {
      margin-top: 1rem;
    }

    .generator360-prompt-details summary {
      cursor: pointer;
      color: #ffd166;
      font-size: 0.9rem;
    }

    .generator360-prompt-details pre {
      background: #0a0a1a;
      padding: 1rem;
      border-radius: 8px;
      overflow-x: auto;
      font-size: 0.8rem;
      color: #a0a0a0;
      white-space: pre-wrap;
      word-wrap: break-word;
    }

    .generator360-locations-section {
      margin-top: 2rem;
      border-top: 1px solid #333;
      padding-top: 1.5rem;
    }

    .generator360-locations-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(200px, 100%), 1fr));
      gap: 1rem;
    }

    .generator360-location-card {
      background: #16213e;
      border-radius: 8px;
      overflow: hidden;
      position: relative;
    }

    .generator360-location-card img {
      width: 100%;
      height: 150px;
      object-fit: cover;
    }

    .generator360-location-info {
      padding: 0.75rem;
    }

    .generator360-location-info h4 {
      margin: 0 0 0.25rem;
      font-size: 0.9rem;
      color: #fff;
    }

    .generator360-location-info p {
      margin: 0 0 0.25rem;
      font-size: 0.8rem;
      color: #a0a0a0;
    }

    .generator360-location-info small {
      font-size: 0.7rem;
      color: #666;
    }

    .generator360-location-use {
      position: absolute;
      top: 0.5rem;
      right: 0.5rem;
      padding: 0.25rem 0.5rem;
      background: rgba(233, 69, 96, 0.9);
      border: none;
      border-radius: 4px;
      color: white;
      font-size: 0.75rem;
      cursor: pointer;
    }

    .generator360-location-use:hover {
      background: #e94560;
    }

    /* Generate button in tour mode */
    .generator360-generate-btn {
      background: linear-gradient(135deg, #8fffc4, #7ce0ff);
      color: #02111f;
      border: none;
      padding: 0.75rem 1.5rem;
      border-radius: 8px;
      font-size: 1rem;
      cursor: pointer;
      transition: all 0.2s ease;
      font-weight: 600;
    }

    .generator360-generate-btn:hover {
      transform: translateY(-2px);
      box-shadow: 0 0 26px rgba(124, 224, 255, 0.36);
    }

    /* Responsive */
    @media (max-width: 768px) {
      .generator360-modal {
        align-items: flex-start;
        padding: max(10px, env(safe-area-inset-top)) max(10px, env(safe-area-inset-right)) max(10px, env(safe-area-inset-bottom)) max(10px, env(safe-area-inset-left));
      }

      .generator360-modal-content {
        width: 100%;
        max-height: calc(100dvh - max(20px, env(safe-area-inset-top)) - max(20px, env(safe-area-inset-bottom)));
        padding: 1.25rem;
        border-radius: 16px;
      }

      .generator360-result-actions {
        flex-direction: column;
      }

      .generator360-btn {
        width: 100%;
      }
    }

    @media (max-width: 420px) {
      .generator360-modal-content {
        padding: 1rem;
      }

      .generator360-modal-close {
        top: 0.5rem;
        right: 0.5rem;
      }

      .generator360-input-section,
      .generator360-locations-section {
        margin-top: 1rem;
        margin-bottom: 1rem;
      }

      .generator360-result {
        padding: 1rem;
      }
    }
  `;
  
  document.head.appendChild(style);
}

export default {
  create360GeneratorModal,
  create360GenerateButton,
  add360GeneratorStyles
};
