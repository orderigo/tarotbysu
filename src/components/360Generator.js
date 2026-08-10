/**
 * 360 Image Generator Component
 * Handles the UI and workflow for generating 360 panoramic images
 * from text descriptions using CometAPI and Cloudinary
 */

import { generate360Image, getMyLocations } from '../services/360ImageService.js';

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

      const result = await generate360Image(location, getUserId());
      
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
        <div class="360-locations-grid">
          ${locations.map(loc => `
            <div class="360-location-card" data-location-id="${loc.id}">
              <img src="${loc.image_url}" alt="${loc.location_name}" loading="lazy">
              <div class="360-location-info">
                <h4>${loc.location_name}</h4>
                <p>${loc.era || 'No era specified'}</p>
                <small>${new Date(loc.generated_at).toLocaleDateString()}</small>
              </div>
              <button class="360-location-use" data-url="${loc.image_url}">Use</button>
            </div>
          `).join('')}
        </div>
      `;

      // Add event listeners to "Use" buttons
      locationsList.querySelectorAll('.360-location-use').forEach(btn => {
        btn.addEventListener('click', () => {
          const url = btn.dataset.url;
          onComplete({ imageUrl: url, fromSaved: true });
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
      <div class="360-result">
        <h3>Generated 360 Panorama</h3>
        <img src="${result.imageUrl}" alt="Generated 360 image" class="360-result-image">
        <div class="360-result-actions">
          <button class="360-btn 360-btn--primary" data-use-image="${result.imageUrl}">Use This Image</button>
          <button class="360-btn" data-copy-url="${result.imageUrl}">Copy URL</button>
        </div>
        <details class="360-prompt-details">
          <summary>View Generation Prompt</summary>
          <pre>${result.prompt}</pre>
        </details>
      </div>
    `;

    // Add event listeners
    resultElement.querySelector('[data-use-image]')?.addEventListener('click', () => {
      onComplete({ imageUrl: result.imageUrl });
      closeModal();
    });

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
      statusElement.className = `360-status 360-status--${type}`;
    }
  }

  /**
   * Open the modal
   */
  function open() {
    if (modal) return;

    modal = document.createElement('div');
    modal.className = '360-modal';
    modal.innerHTML = `
      <div class="360-modal-backdrop" data-close-modal></div>
      <div class="360-modal-content" role="dialog" aria-modal="true" aria-labelledby="360-modal-title">
        <button class="360-modal-close" type="button" aria-label="Close" data-close-modal>&times;</button>
        <h2 id="360-modal-title">Generate 360 Panorama</h2>
        
        <div class="360-input-section">
          <label for="360-location-input">
            Describe the location you want to generate:
            <span class="360-hint">(e.g., "1885 မန်းလေးမြို့", "Ancient Bagan temples", "Colonial Yangon street")</span>
          </label>
          <input 
            id="360-location-input" 
            type="text" 
            data-360-input 
            placeholder="Enter location description..."
            autocomplete="off"
          >
          <button type="button" class="360-btn 360-btn--primary" data-360-generate>
            Generate 360 Image
          </button>
          <div class="360-status" data-360-status></div>
        </div>

        <div class="360-result-section" data-360-result hidden></div>
        
        <div class="360-locations-section">
          <h3>My Locations</h3>
          <div class="360-locations-list" data-360-locations>
            <p>Loading saved locations...</p>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
    
    // Get elements
    statusElement = modal.querySelector('[data-360-status]');
    resultElement = modal.querySelector('[data-360-result]');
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
    className = '360-generate-btn',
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
  const style = document.createElement('style');
  style.textContent = `
    /* 360 Generator Modal Styles */
    .360-modal {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      z-index: 10000;
      display: flex;
      align-items: center;
      justify-content: center;
      background: rgba(0, 0, 0, 0.7);
    }

    .360-modal-backdrop {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      cursor: pointer;
    }

    .360-modal-content {
      position: relative;
      background: #1a1a2e;
      color: #fff;
      padding: 2rem;
      border-radius: 12px;
      max-width: 90vw;
      max-height: 90vh;
      overflow-y: auto;
      box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5);
    }

    .360-modal-close {
      position: absolute;
      top: 1rem;
      right: 1rem;
      background: none;
      border: none;
      color: #fff;
      font-size: 2rem;
      cursor: pointer;
      padding: 0.5rem;
      line-height: 1;
    }

    .360-modal-close:hover {
      color: #ff6b6b;
    }

    .360-modal-content h2 {
      margin: 0 0 1.5rem;
      font-size: 1.5rem;
      color: #e94560;
    }

    .360-modal-content h3 {
      margin: 1.5rem 0 1rem;
      font-size: 1.2rem;
      color: #0f3460;
    }

    .360-input-section {
      margin-bottom: 2rem;
    }

    .360-input-section label {
      display: block;
      margin-bottom: 0.5rem;
      font-size: 0.9rem;
      color: #a0a0a0;
    }

    .360-hint {
      display: block;
      font-size: 0.8rem;
      color: #666;
      margin-top: 0.25rem;
    }

    .360-input-section input {
      width: 100%;
      padding: 0.75rem 1rem;
      border: 2px solid #333;
      border-radius: 8px;
      background: #16213e;
      color: #fff;
      font-size: 1rem;
      margin-bottom: 1rem;
    }

    .360-input-section input:focus {
      outline: none;
      border-color: #e94560;
    }

    .360-input-section input::placeholder {
      color: #666;
    }

    .360-btn {
      padding: 0.75rem 1.5rem;
      border: none;
      border-radius: 8px;
      font-size: 1rem;
      cursor: pointer;
      transition: all 0.2s ease;
      font-weight: 600;
    }

    .360-btn--primary {
      background: linear-gradient(135deg, #e94560, #ff6b6b);
      color: white;
    }

    .360-btn--primary:hover {
      transform: translateY(-2px);
      box-shadow: 0 4px 12px rgba(233, 69, 96, 0.4);
    }

    .360-btn:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }

    .360-status {
      margin-top: 1rem;
      padding: 0.75rem 1rem;
      border-radius: 8px;
      font-size: 0.9rem;
    }

    .360-status--info {
      background: #16213e;
      color: #a0a0a0;
    }

    .360-status--loading {
      background: #16213e;
      color: #ffd166;
    }

    .360-status--success {
      background: #06d6a0;
      color: #1a1a2e;
    }

    .360-status--error {
      background: #ff6b6b;
      color: #1a1a2e;
    }

    .360-result {
      margin-top: 1.5rem;
      padding: 1.5rem;
      background: #16213e;
      border-radius: 12px;
    }

    .360-result-image {
      width: 100%;
      max-height: 300px;
      object-fit: contain;
      border-radius: 8px;
      margin-bottom: 1rem;
      background: #000;
    }

    .360-result-actions {
      display: flex;
      gap: 1rem;
      margin-bottom: 1rem;
    }

    .360-prompt-details {
      margin-top: 1rem;
    }

    .360-prompt-details summary {
      cursor: pointer;
      color: #ffd166;
      font-size: 0.9rem;
    }

    .360-prompt-details pre {
      background: #0a0a1a;
      padding: 1rem;
      border-radius: 8px;
      overflow-x: auto;
      font-size: 0.8rem;
      color: #a0a0a0;
      white-space: pre-wrap;
      word-wrap: break-word;
    }

    .360-locations-section {
      margin-top: 2rem;
      border-top: 1px solid #333;
      padding-top: 1.5rem;
    }

    .360-locations-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
      gap: 1rem;
    }

    .360-location-card {
      background: #16213e;
      border-radius: 8px;
      overflow: hidden;
      position: relative;
    }

    .360-location-card img {
      width: 100%;
      height: 150px;
      object-fit: cover;
    }

    .360-location-info {
      padding: 0.75rem;
    }

    .360-location-info h4 {
      margin: 0 0 0.25rem;
      font-size: 0.9rem;
      color: #fff;
    }

    .360-location-info p {
      margin: 0 0 0.25rem;
      font-size: 0.8rem;
      color: #a0a0a0;
    }

    .360-location-info small {
      font-size: 0.7rem;
      color: #666;
    }

    .360-location-use {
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

    .360-location-use:hover {
      background: #e94560;
    }

    /* Generate button in tour mode */
    .360-generate-btn {
      background: linear-gradient(135deg, #e94560, #ff6b6b);
      color: white;
      border: none;
      padding: 0.75rem 1.5rem;
      border-radius: 8px;
      font-size: 1rem;
      cursor: pointer;
      transition: all 0.2s ease;
      font-weight: 600;
    }

    .360-generate-btn:hover {
      transform: translateY(-2px);
      box-shadow: 0 4px 12px rgba(233, 69, 96, 0.4);
    }

    /* Responsive */
    @media (max-width: 768px) {
      .360-modal-content {
        padding: 1.5rem;
        margin: 1rem;
      }

      .360-result-actions {
        flex-direction: column;
      }

      .360-btn {
        width: 100%;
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
