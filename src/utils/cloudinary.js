/**
 * Cloudinary Utility
 * Handles image uploads to Cloudinary CDN
 */

const CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
const API_KEY = import.meta.env.VITE_CLOUDINARY_API_KEY;
const API_SECRET = import.meta.env.VITE_CLOUDINARY_API_SECRET;
const UPLOAD_PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;

const CLOUDINARY_URL = `https://api.cloudinary.com/v1_1/${CLOUD_NAME}`;

/**
 * Generate Cloudinary signature for direct upload
 * @param {Object} params - Upload parameters
 * @param {string} params.public_id - Public ID for the file
 * @param {string} params.folder - Folder to upload to
 * @returns {Object} Signature and timestamp
 */
function getUploadPreset() {
  if (!UPLOAD_PRESET) {
    throw new Error('Cloudinary upload failed: VITE_CLOUDINARY_UPLOAD_PRESET is not configured. Create an unsigned upload preset in Cloudinary and add its name to your environment.');
  }

  return UPLOAD_PRESET;
}

function getCloudinaryErrorMessage(errorData, fallback) {
  const message = errorData?.error?.message || fallback;

  if (/upload preset.*not found/i.test(message)) {
    return `${message}. Check that VITE_CLOUDINARY_UPLOAD_PRESET is set to an existing unsigned upload preset for cloud ${CLOUD_NAME}.`;
  }

  return message;
}

function generateSignature(params) {
  const timestamp = Math.floor(Date.now() / 1000);
  const signatureString = Object.entries(params)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join('&') + timestamp + API_SECRET;

  // Simple SHA-1 hash (in production, use crypto library)
  const signature = sha1(signatureString);
  
  return { signature, timestamp };
}

/**
 * Simple SHA-1 implementation for browser
 * Note: In Node.js, use crypto.createHash('sha1')
 */
function sha1(message) {
  // This is a simplified version - in production, use a proper SHA-1 library
  // For now, we'll use the Web Crypto API if available
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    return crypto.subtle.digest('SHA-1', new TextEncoder().encode(message))
      .then(buffer => {
        const hashArray = Array.from(new Uint8Array(buffer));
        return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
      });
  }
  
  // Fallback - not secure for production
  console.warn('Using insecure SHA-1 fallback. Use Web Crypto API in production.');
  return 'fallback-signature';
}

/**
 * Upload base64 image data to Cloudinary
 * @param {string} base64Data - Base64 encoded image data
 * @param {Object} options - Upload options
 * @param {string} options.folder - Folder to upload to (default: '360-images')
 * @param {string} options.public_id - Custom public ID
 * @param {string} options.resource_type - Resource type (default: 'image')
 * @returns {Promise<Object>} Upload result with secure_url
 */
export async function uploadImage(base64Data, options = {}) {
  const {
    folder = '360-images',
    public_id = `360-${Date.now()}`,
    resource_type = 'image'
  } = options;

  try {
    // Convert base64 to blob
    const response = await fetch(base64Data);
    const blob = await response.blob();
    
    // Create FormData for upload
    const formData = new FormData();
    formData.append('file', blob, `${public_id}.jpg`);
    formData.append('upload_preset', getUploadPreset());
    formData.append('folder', folder);
    formData.append('public_id', public_id);
    formData.append('resource_type', resource_type);

    // For unsigned uploads, we need to use upload preset
    // Alternatively, use signed upload
    const timestamp = Math.floor(Date.now() / 1000);
    
    // Use unsigned upload with preset
    const uploadUrl = `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/${resource_type}/upload`;
    
    const uploadResponse = await fetch(uploadUrl, {
      method: 'POST',
      body: formData
    });

    if (!uploadResponse.ok) {
      const errorData = await uploadResponse.json();
      throw new Error(`Cloudinary upload failed: ${getCloudinaryErrorMessage(errorData, uploadResponse.statusText)}`);
    }

    const result = await uploadResponse.json();
    return result;
  } catch (error) {
    console.error('Error uploading to Cloudinary:', error);
    throw error;
  }
}

/**
 * Upload image using signed API (more secure)
 * @param {string} base64Data - Base64 encoded image data
 * @param {Object} options - Upload options
 * @returns {Promise<Object>} Upload result
 */
export async function uploadImageSigned(base64Data, options = {}) {
  const {
    folder = '360-images',
    public_id = `360-${Date.now()}`,
    resource_type = 'image'
  } = options;

  try {
    // Convert base64 to blob
    const response = await fetch(base64Data);
    const blob = await response.blob();
    
    // Create FormData
    const formData = new FormData();
    formData.append('file', blob, `${public_id}.jpg`);
    formData.append('folder', folder);
    formData.append('public_id', public_id);
    formData.append('resource_type', resource_type);
    formData.append('timestamp', Math.floor(Date.now() / 1000));
    formData.append('api_key', API_KEY);

    // Generate signature
    const params = {
      folder,
      public_id,
      resource_type,
      timestamp: Math.floor(Date.now() / 1000)
    };
    
    const { signature, timestamp } = generateSignature(params);
    formData.append('signature', signature);

    const uploadUrl = `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/${resource_type}/upload`;
    
    const uploadResponse = await fetch(uploadUrl, {
      method: 'POST',
      body: formData
    });

    if (!uploadResponse.ok) {
      const errorData = await uploadResponse.json();
      throw new Error(`Cloudinary upload failed: ${getCloudinaryErrorMessage(errorData, uploadResponse.statusText)}`);
    }

    return await uploadResponse.json();
  } catch (error) {
    console.error('Error uploading to Cloudinary (signed):', error);
    throw error;
  }
}

/**
 * Upload base64 image using fetch (simpler approach)
 * @param {string} base64Data - Base64 encoded image (data:image/jpeg;base64,...)
 * @param {Object} options - Upload options
 * @returns {Promise<Object>} Upload result with secure_url
 */
export async function uploadBase64Image(base64Data, options = {}) {
  const {
    folder = '360-images',
    public_id = `360-${Date.now()}`,
    resource_type = 'image'
  } = options;

  try {
    // Extract base64 content (remove data URL prefix if present)
    const base64Content = base64Data.split(',')[1] || base64Data;
    
    const uploadUrl = `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/${resource_type}/upload`;
    
    const response = await fetch(uploadUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        file: `data:image/jpeg;base64,${base64Content}`,
        upload_preset: getUploadPreset(),
        folder: folder,
        public_id: public_id,
        resource_type: resource_type
      })
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`Cloudinary upload failed: ${getCloudinaryErrorMessage(errorData, response.statusText)}`);
    }

    return await response.json();
  } catch (error) {
    console.error('Error uploading base64 to Cloudinary:', error);
    throw error;
  }
}

/**
 * Delete an image from Cloudinary
 * @param {string} public_id - Public ID of the image
 * @param {string} resource_type - Resource type (default: 'image')
 * @returns {Promise<Object>} Deletion result
 */
export async function deleteImage(public_id, resource_type = 'image') {
  try {
    const timestamp = Math.floor(Date.now() / 1000);
    const signatureString = `public_id=${public_id}&resource_type=${resource_type}&timestamp=${timestamp}${API_SECRET}`;
    
    // Simple hash for demo (use proper SHA-1 in production)
    const signature = await sha1(signatureString);
    
    const deleteUrl = `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/${resource_type}/destroy`;
    
    const response = await fetch(deleteUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        public_id,
        resource_type,
        timestamp,
        api_key: API_KEY,
        signature
      })
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`Cloudinary delete failed: ${errorData.error?.message || response.statusText}`);
    }

    return await response.json();
  } catch (error) {
    console.error('Error deleting from Cloudinary:', error);
    throw error;
  }
}

export default {
  uploadImage,
  uploadImageSigned,
  uploadBase64Image,
  deleteImage
};
