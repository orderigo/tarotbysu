/**
 * Profile Component
 * Handles user profile with My Locations feature
 */

import { getMyLocations, deleteLocation, saveCapturedImage } from '../services/360ImageService.js';
import { supabase } from '../lib/supabaseClient.js';

/**
 * Create Profile Modal with My Locations tab
 * @param {Object} options - Configuration options
 * @param {string} options.userId - Current user ID
 * @param {Function} options.onClose - Callback when modal closes
 * @param {Function} options.onSelectLocation - Callback when a location is selected
 * @returns {Object} Modal control methods
 */
export function createProfileModal(options = {}) {
  const {
    userId = null,
    onClose = () => {},
    onSelectLocation = () => {},
    onGenerateNew = () => {}
  } = options;

  const getUserId = () => (typeof userId === 'function' ? userId() : userId);

  let modal = null;
  let currentTab = 'profile';
  let locationsList = null;
  let profileImageUrl = '';

  function readLocalProfile() {
    try { return JSON.parse(window.localStorage?.getItem('portal-profile') || '{}'); } catch (_error) { return {}; }
  }

  function writeLocalProfile(nextProfile) {
    window.localStorage?.setItem('portal-profile', JSON.stringify({ ...readLocalProfile(), ...nextProfile }));
  }

  function fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  /**
   * Load and display user's saved 360 locations
   */
  async function loadLocations() {
    const resolvedUserId = getUserId();
    if (!resolvedUserId) {
      locationsList.innerHTML = '<p>Please log in to view your saved locations.</p>';
      return;
    }

    try {
      const locations = await getMyLocations(resolvedUserId);
      
      if (locations.length === 0) {
        locationsList.innerHTML = `
          <div class="profile-empty-state">
            <p>No saved images or 3D captures yet.</p>
            <p>Use Capture Camera workflows to save images and TripoSplat reconstructions here.</p>
          </div>
        `;
        return;
      }

      locationsList.innerHTML = `
        <div class="profile-locations-grid">
          ${locations.map(loc => `
            <div class="profile-location-card" data-location-id="${loc.id}">
              <div class="profile-location-image">
                ${loc.image_url ? `<img src="${loc.image_url}" alt="${loc.location_name}" loading="lazy">` : '<div class="profile-location-placeholder">3D Model</div>'}
                <div class="profile-location-actions">
                  ${loc.image_url ? `<button class="profile-btn profile-btn--use" data-action="use" data-id="${loc.id}" data-url="${loc.image_url}">
                    <span>Use</span>
                  </button>` : ''}
                  <button class="profile-btn profile-btn--delete" data-action="delete" data-id="${loc.id}">
                    <span>Delete</span>
                  </button>
                </div>
              </div>
              <div class="profile-location-info">
                <h4>${loc.location_name}</h4>
                <p class="profile-location-era">${loc.type || loc.era || 'Saved capture'}</p>
                ${loc.metadata?.tripo_splat_world?.worldUrl ? `<a class="profile-model-link" href="${loc.metadata.tripo_splat_world.worldUrl}" target="_blank" rel="noopener noreferrer" download>Download / View PLY model</a>` : ''}
                <p class="profile-location-date">${new Date(loc.generated_at || loc.created_at || Date.now()).toLocaleDateString()}</p>
              </div>
            </div>
          `).join('')}
        </div>
      `;

      // Add event listeners
      locationsList.querySelectorAll('[data-action="use"]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const url = btn.dataset.url;
          const location = locations.find((item) => item.id === btn.dataset.id);
          onSelectLocation({ imageUrl: url, metadata: location?.metadata || null, layeredPanorama: location?.metadata?.layered_panorama || null });
          closeModal();
        });
      });

      locationsList.querySelectorAll('[data-action="delete"]').forEach(btn => {
        btn.addEventListener('click', async (e) => {
          e.stopPropagation();
          const locationId = btn.dataset.id;
          
          if (confirm('Are you sure you want to delete this location?')) {
            try {
              const result = await deleteLocation(locationId, resolvedUserId);
              if (result.success) {
                // Refresh the list
                await loadLocations();
              } else {
                alert('Failed to delete location: ' + result.error);
              }
            } catch (error) {
              alert('Error deleting location: ' + error.message);
            }
          }
        });
      });
    } catch (error) {
      console.error('Error loading locations:', error);
      locationsList.innerHTML = '<p>Error loading saved locations.</p>';
    }
  }

  /**
   * Load profile data
   */
  async function loadProfile() {
    const resolvedUserId = getUserId();
    const { data: { user } = {} } = supabase ? await supabase.auth.getUser() : { data: { user: null } };
    if (!resolvedUserId || !supabase) return { email: user?.email || 'Unknown', role: 'viewer', created_at: user?.created_at || null };

    try {
      const { data: profile, error } = await supabase
        .from('profiles')
        .select('id, email, role, status, created_at')
        .eq('id', resolvedUserId)
        .single();

      if (error || !profile) {
        // Profile doesn't exist, show default
        return { email: user?.email || 'Unknown', role: 'viewer', created_at: user?.created_at || null };
      }

      return { ...profile, email: profile.email || user?.email || 'Unknown', role: profile.role || 'viewer', created_at: profile.created_at || user?.created_at || null };
    } catch (error) {
      console.error('Error loading profile:', error);
      return { email: user?.email || 'Unknown', role: 'viewer', created_at: user?.created_at || null };
    }
  }

  /**
   * Switch between tabs
   */
  function switchTab(tabName) {
    currentTab = tabName;
    
    // Update tab buttons
    modal.querySelectorAll('[data-tab]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });

    // Update tab content
    modal.querySelectorAll('[data-tab-content]').forEach(content => {
      content.classList.toggle('active', content.dataset.tabContent === tabName);
    });

    // Load data for specific tabs
    if (tabName === 'locations') {
      loadLocations();
    }
  }

  /**
   * Open the modal
   */
  async function open() {
    if (modal) return;

    modal = document.createElement('div');
    modal.className = 'profile-modal';
    modal.innerHTML = `
      <div class="profile-modal-backdrop" data-close-modal></div>
      <div class="profile-modal-content" role="dialog" aria-modal="true" aria-labelledby="profile-modal-title">
        <button class="profile-modal-close" type="button" aria-label="Close" data-close-modal>&times;</button>
        
        <div class="profile-header">
          <h2 id="profile-modal-title">Profile</h2>
          <div class="profile-tabs">
            <button class="profile-tab active" data-tab="profile">Profile</button>
            <button class="profile-tab" data-tab="locations">My Captures</button>
            <button class="profile-tab" data-tab="settings">Settings</button>
          </div>
        </div>

        <div class="profile-content">
          <!-- Profile Tab -->
          <div class="profile-tab-content active" data-tab-content="profile">
            <div class="profile-section">
              <h3>User Information</h3>
              <div class="profile-avatar" data-profile-avatar></div>
              <label class="profile-upload">Upload human Profile image
                <input type="file" accept="image/*" data-profile-image-upload>
              </label>
              <p class="profile-hint" data-profile-upload-status>Use a clear human portrait for Selfie Mode travel photography.</p>
              <div class="profile-info" data-profile-info>
                <p>Loading profile...</p>
              </div>
            </div>
          </div>

          <!-- My Locations Tab -->
          <div class="profile-tab-content" data-tab-content="locations">
            <div class="profile-section">
              <h3>My Captures & 3D Models</h3>
              <p class="profile-hint">Saved normal captures, AI travel photos, 360 panoramas, and TripoSplat model metadata.</p>
              <div class="profile-locations" data-profile-locations>
                <p>Loading locations...</p>
              </div>
            </div>
          </div>

          <!-- Settings Tab -->
          <div class="profile-tab-content" data-tab-content="settings">
            <div class="profile-section">
              <h3>Settings</h3>
              <div class="profile-settings">
                <div class="profile-setting">
                  <label>
                    <input type="checkbox" checked> Enable 360 Generation
                  </label>
                </div>
                <div class="profile-setting">
                  <label>
                    <input type="checkbox" checked> Save to My Locations
                  </label>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="profile-footer">
          <button class="profile-btn profile-btn--generate" data-generate-new>Generate New 360 Image</button>
          <button class="profile-btn profile-btn--signout" data-signout>Sign Out</button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    // Get elements
    locationsList = modal.querySelector('[data-profile-locations]');
    const profileInfo = modal.querySelector('[data-profile-info]');
    const profileAvatar = modal.querySelector('[data-profile-avatar]');
    const uploadStatus = modal.querySelector('[data-profile-upload-status]');
    const uploadInput = modal.querySelector('[data-profile-image-upload]');
    const renderAvatar = () => {
      profileImageUrl = readLocalProfile().profileImageUrl || '';
      profileAvatar.innerHTML = profileImageUrl ? `<img src="${profileImageUrl}" alt="Profile portrait">` : '<span>No profile image uploaded</span>';
    };
    renderAvatar();

    // Add event listeners
    modal.querySelectorAll('[data-close-modal]').forEach(el => {
      el.addEventListener('click', closeModal);
    });

    modal.querySelectorAll('[data-tab]').forEach(btn => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    modal.querySelector('[data-signout]').addEventListener('click', async () => {
      if (supabase) {
        await supabase.auth.signOut();
      }
      closeModal();
      onClose();
    });

    uploadInput.addEventListener('change', async () => {
      const file = uploadInput.files?.[0];
      const resolvedUserId = getUserId();
      if (!file) return;
      if (!file.type.startsWith('image/')) { uploadStatus.textContent = 'Please choose an image file.'; return; }
      if (!resolvedUserId) { uploadStatus.textContent = 'Please log in before uploading a Profile image.'; return; }
      uploadStatus.textContent = 'Uploading Profile image...';
      const imageData = await fileToDataUrl(file);
      const result = await saveCapturedImage(imageData, resolvedUserId, { folder: 'profile-images', name: 'Profile Human Portrait', captureType: 'profile_image' });
      if (result.success) {
        writeLocalProfile({ profileImageUrl: result.imageUrl });
        renderAvatar();
        uploadStatus.textContent = 'Profile image uploaded. Selfie Mode can use it now.';
      } else {
        uploadStatus.textContent = result.error || 'Profile image upload failed.';
      }
    });

    modal.querySelector('[data-generate-new]').addEventListener('click', () => {
      closeModal();
      onGenerateNew();
    });

    // Load profile data
    const resolvedUserId = getUserId();
    if (resolvedUserId) {
      const profile = await loadProfile();
      profileInfo.innerHTML = `
        <div class="profile-info-item">
          <span class="profile-info-label">Email</span>
          <span class="profile-info-value">${profile.email || 'Unknown'}</span>
        </div>
        <div class="profile-info-item">
          <span class="profile-info-label">Role</span>
          <span class="profile-info-value">${profile.role || 'viewer'}</span>
        </div>
        <div class="profile-info-item">
          <span class="profile-info-label">Member Since</span>
          <span class="profile-info-value">${profile.created_at ? new Date(profile.created_at).toLocaleDateString() : 'Unknown'}</span>
        </div>
      `;
    } else {
      profileInfo.innerHTML = '<p>Please log in to view Email, Role, and Member Since.</p>';
      locationsList.innerHTML = '<p>Please log in to view My Captures & 3D Models.</p>';
    }

    // Load locations if starting on locations tab
    if (currentTab === 'locations') {
      await loadLocations();
    }
  }

  /**
   * Close the modal
   */
  function closeModal() {
    if (!modal) return;
    modal.remove();
    modal = null;
    locationsList = null;
    onClose();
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
    switchTab
  };
}

/**
 * Add CSS styles for the Profile modal
 */
export function addProfileStyles() {
  if (document.getElementById('profile-modal-styles')) return;

  const style = document.createElement('style');
  style.id = 'profile-modal-styles';
  style.textContent = `
    /* Profile Modal Styles */
    .profile-modal {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      z-index: 10000;
      display: flex;
      align-items: center;
      justify-content: center;
      background: rgba(0, 0, 0, 0.8);
    }

    .profile-modal-backdrop {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      cursor: pointer;
    }

    .profile-modal-content {
      position: relative;
      background: #1a1a2e;
      color: #fff;
      width: 90vw;
      max-width: 800px;
      max-height: 90vh;
      border-radius: 16px;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5);
    }

    .profile-modal-close {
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
      z-index: 10;
    }

    .profile-modal-close:hover {
      color: #ff6b6b;
    }

    .profile-header {
      padding: 1.5rem;
      border-bottom: 1px solid #333;
    }

    .profile-header h2 {
      margin: 0 0 1rem;
      font-size: 1.5rem;
      color: #e94560;
    }

    .profile-tabs {
      display: flex;
      gap: 0.5rem;
    }

    .profile-tab {
      padding: 0.5rem 1rem;
      background: #16213e;
      border: none;
      border-radius: 8px;
      color: #a0a0a0;
      cursor: pointer;
      font-size: 0.9rem;
      transition: all 0.2s ease;
    }

    .profile-tab:hover {
      background: #0f3460;
      color: #fff;
    }

    .profile-tab.active {
      background: #e94560;
      color: #fff;
    }

    .profile-content {
      flex: 1;
      overflow-y: auto;
      padding: 1.5rem;
    }

    .profile-section {
      margin-bottom: 2rem;
    }

    .profile-section h3 {
      margin: 0 0 1rem;
      font-size: 1.2rem;
      color: #fff;
    }

    .profile-hint {
      color: #666;
      font-size: 0.9rem;
      margin: 0 0 1rem;
    }

    .profile-avatar {
      display: grid;
      place-items: center;
      min-height: 160px;
      margin-bottom: 1rem;
      border: 1px dashed rgba(143, 255, 196, 0.35);
      border-radius: 16px;
      background: #101936;
      color: #a0a0a0;
      overflow: hidden;
    }

    .profile-avatar img {
      width: 100%;
      max-height: 280px;
      object-fit: contain;
    }

    .profile-upload {
      display: grid;
      gap: 0.5rem;
      margin-bottom: 0.75rem;
      color: #d9e6ff;
      font-weight: 700;
    }

    .profile-info {
      background: #16213e;
      border-radius: 8px;
      padding: 1rem;
    }

    .profile-info-item {
      display: flex;
      justify-content: space-between;
      padding: 0.75rem 0;
      border-bottom: 1px solid #333;
    }

    .profile-info-item:last-child {
      border-bottom: none;
    }

    .profile-info-label {
      color: #a0a0a0;
    }

    .profile-info-value {
      color: #fff;
    }

    .profile-locations {
      min-height: 200px;
    }

    .profile-empty-state {
      text-align: center;
      padding: 2rem;
      color: #666;
    }

    .profile-locations-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
      gap: 1rem;
    }

    .profile-location-card {
      background: #16213e;
      border-radius: 12px;
      overflow: hidden;
      transition: transform 0.2s ease;
    }

    .profile-location-card:hover {
      transform: translateY(-4px);
    }

    .profile-location-image {
      position: relative;
      height: 180px;
      overflow: hidden;
    }

    .profile-location-placeholder {
      display: grid;
      place-items: center;
      min-height: 180px;
      color: #8fffc4;
      background: linear-gradient(135deg, #101936, #0f3460);
      font-weight: 800;
    }

    .profile-location-image img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    .profile-location-actions {
      position: absolute;
      top: 0.5rem;
      right: 0.5rem;
      display: flex;
      gap: 0.25rem;
    }

    .profile-btn {
      padding: 0.5rem 0.75rem;
      border: none;
      border-radius: 6px;
      font-size: 0.8rem;
      cursor: pointer;
      transition: all 0.2s ease;
      font-weight: 600;
    }

    .profile-btn--use {
      background: #06d6a0;
      color: #1a1a2e;
    }

    .profile-btn--use:hover {
      background: #118ab2;
    }

    .profile-btn--delete {
      background: #ff6b6b;
      color: #1a1a2e;
    }

    .profile-btn--delete:hover {
      background: #e94560;
    }

    .profile-btn--signout {
      background: #666;
      color: #fff;
      width: 100%;
      padding: 0.75rem;
    }

    .profile-btn--signout:hover {
      background: #ff6b6b;
    }

    .profile-location-info {
      padding: 1rem;
    }

    .profile-location-info h4 {
      margin: 0 0 0.25rem;
      font-size: 1rem;
      color: #fff;
    }

    .profile-location-era {
      margin: 0 0 0.25rem;
      font-size: 0.85rem;
      color: #ffd166;
    }

    .profile-model-link {
      display: inline-block;
      margin: 0.35rem 0;
      color: #8fffc4;
      font-size: 0.8rem;
      font-weight: 800;
    }

    .profile-location-date {
      margin: 0;
      font-size: 0.75rem;
      color: #666;
    }

    .profile-footer {
      padding: 1rem 1.5rem;
      border-top: 1px solid #333;
    }

    .profile-settings {
      background: #16213e;
      border-radius: 8px;
      padding: 1rem;
    }

    .profile-setting {
      padding: 0.75rem 0;
      border-bottom: 1px solid #333;
    }

    .profile-setting:last-child {
      border-bottom: none;
    }

    .profile-setting label {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      cursor: pointer;
      color: #a0a0a0;
    }

    .profile-setting input[type="checkbox"] {
      width: 18px;
      height: 18px;
      accent-color: #e94560;
    }

    /* Tab content visibility */
    .profile-tab-content {
      display: none;
    }

    .profile-tab-content.active {
      display: block;
    }

    /* Responsive */
    @media (max-width: 768px) {
      .profile-modal-content {
        width: 95vw;
        margin: 1rem;
      }

      .profile-tabs {
        flex-wrap: wrap;
      }

      .profile-tab {
        flex: 1 1 auto;
        min-width: 100px;
      }

      .profile-locations-grid {
        grid-template-columns: 1fr;
      }
    }
  `;
  
  document.head.appendChild(style);
}

export default {
  createProfileModal,
  addProfileStyles
};
