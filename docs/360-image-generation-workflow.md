# 360 Image Generation Workflow

## Overview

This document describes the complete workflow for generating 360 panoramic images from text descriptions using:
- **Supabase Edge Function** (`generate-360-image`) for the server-side generation workflow
- **CometAPI** with Gemini models (LLM and Image generation), called only from the Edge Function
- **Cloudinary** for image storage and CDN delivery, uploaded only from the Edge Function
- **Supabase** for user data and saved locations

## Workflow Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                        User Input                                  │
│              (e.g., "1885 မန်းလေးမြို့")                            │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                   Step 1: Generate Detailed Prompt                 │
│              (Using CometAPI - gemini-3.1-flash-lite-preview)       │
│  - Create a highly detailed prompt for 360 panorama generation     │
│  - Include historical accuracy, lighting, atmosphere, etc.        │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                   Step 2: Generate 360 Image                        │
│              (Using CometAPI - gemini-3.1-flash-lite-image)        │
│  - Generate equirectangular panorama (2:1 aspect ratio)            │
│  - Return base64 encoded image data                              │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                   Step 3: Upload to Cloudinary                     │
│  - Upload the generated image to Cloudinary CDN                    │
│  - Get secure URL for the uploaded image                           │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                   Step 4: Save to Supabase                         │
│  - Save location metadata to user_locations table                 │
│  - Include: user_id, location_name, era, image_url, prompt, etc.  │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                   Step 5: Display in App                            │
│  - Show the generated image in the 360 viewer                      │
│  - Add to "My Locations" in user profile                           │
└─────────────────────────────────────────────────────────────────┘
```

## Setup Instructions

### 1. Environment Variables

Add only public Supabase values to your `.env` file or Vercel dashboard:

```env
# Supabase Configuration
VITE_SUPABASE_URL=your-supabase-url
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
```

**Where to get these:**
- **CometAPI Key**: [https://api.cometapi.com/console/token](https://api.cometapi.com/console/token)
- **Cloudinary Credentials**: [https://cloudinary.com/console](https://cloudinary.com/console)


### 1.1 Supabase Edge Function Secrets

Deploy `supabase/functions/generate-360-image` and keep CometAPI, Cloudinary, and service-role credentials in Supabase secrets instead of browser-visible `VITE_` variables. See `docs/supabase-edge-function-360-generation.md` for the exact commands.

### 2. Database Setup (Supabase)

For the current Profile screen, run `docs/sql/profile_setup.sql` first. It creates `profiles`, `user_locations`, profile auto-creation triggers, and RLS policies. The older `docs/sql/user_locations_table.sql` is kept only as a legacy table reference:

```sql
-- Create user_locations table
CREATE TABLE IF NOT EXISTS user_locations (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  location_name TEXT NOT NULL,
  era TEXT,
  image_url TEXT NOT NULL,
  cloudinary_public_id TEXT,
  prompt_used TEXT,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  type TEXT NOT NULL DEFAULT '360_panorama',
  metadata JSONB,
  is_favorite BOOLEAN DEFAULT FALSE,
  view_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_user_locations_user_id ON user_locations(user_id);
CREATE INDEX IF NOT EXISTS idx_user_locations_type ON user_locations(type);
CREATE INDEX IF NOT EXISTS idx_user_locations_generated_at ON user_locations(generated_at DESC);
```

### 3. Cloudinary Setup

1. Create a Cloudinary account at [https://cloudinary.com](https://cloudinary.com)
2. Get your API credentials from the dashboard
3. Create an unsigned upload preset in Cloudinary and set `VITE_CLOUDINARY_UPLOAD_PRESET` to that exact preset name

## API Usage

### CometAPI - Text Generation (LLM)

```javascript
import { generateText, generate360Prompt } from '/src/utils/cometapi.js';

// Generate text response
const response = await generateText('Explain how AI works in a few words');

// Generate detailed 360 prompt
const prompt = await generate360Prompt('1885 မန်းလေးမြို့', '1885');
```

### CometAPI - Image Generation

```javascript
import { generateImage, generate360Image } from '/src/utils/cometapi.js';

// Generate image from prompt
const imageData = await generateImage('A beautiful sunset over mountains', {
  generationConfig: {
    aspectRatio: '2:1'  // For 360 panoramas
  }
});

// Full 360 generation workflow
const result = await generate360Image('1885 မန်းလေးမြို့', '1885');
// Returns: { prompt, imageData, imageUrl, savedLocation }
```

### Cloudinary Upload

```javascript
import { uploadBase64Image } from '/src/utils/cloudinary.js';

// Upload base64 image
const result = await uploadBase64Image(base64Data, {
  folder: '360-images',
  public_id: `360-${userId}-${Date.now()}`
});
// Returns: { secure_url, public_id, ... }
```

### 360 Image Service

```javascript
import { 
  generate360Image, 
  getMyLocations, 
  deleteLocation 
} from '/src/services/360ImageService.js';

// Generate and save 360 image
const result = await generate360Image('1885 မန်းလေးမြို့', userId, {
  era: '1885'
});

// Get user's saved locations
const locations = await getMyLocations(userId);

// Delete a location
const result = await deleteLocation(locationId, userId);
```

## UI Components

### 360 Generator Modal

```javascript
import { create360GeneratorModal, add360GeneratorStyles } from '/src/components/360Generator.js';

// Add styles to the page
add360GeneratorStyles();

// Create modal instance
const generatorModal = create360GeneratorModal({
  userId: currentUserId,
  onGenerate: (data) => console.log('Generating:', data),
  onComplete: (result) => {
    // Use the generated image
    console.log('Generated image:', result.imageUrl);
    // Load it into your 360 viewer
    load360Image(result.imageUrl);
  },
  onError: (error) => console.error('Error:', error)
});

// Open the modal
generatorModal.open();
```

### Profile Modal with My Locations

```javascript
import { createProfileModal, addProfileStyles } from '/src/components/Profile.js';

// Add styles
addProfileStyles();

// Create profile modal
const profileModal = createProfileModal({
  userId: currentUserId,
  onClose: () => console.log('Profile closed'),
  onSelectLocation: (location) => {
    // Load selected location into 360 viewer
    load360Image(location.imageUrl);
  }
});

// Open profile modal
profileModal.open();
```

## Integration with Existing App

### In `app.js` (Main Application)

```javascript
// Import the new components
import { create360GeneratorModal, add360GeneratorStyles } from './components/360Generator.js';
import { createProfileModal, addProfileStyles } from './components/Profile.js';

// Add styles when app starts
add360GeneratorStyles();
addProfileStyles();

// Create modal instances
const generatorModal = create360GeneratorModal({
  userId: () => authModal.getSession()?.user?.id,
  onComplete: (result) => {
    // Replace the current panorama with the new one
    const texture = new THREE.TextureLoader().load(result.imageUrl, () => {
      sphere.material.map = texture;
      sphere.material.needsUpdate = true;
    });
  }
});

const profileModal = createProfileModal({
  userId: () => authModal.getSession()?.user?.id,
  onSelectLocation: (location) => {
    const texture = new THREE.TextureLoader().load(location.imageUrl, () => {
      sphere.material.map = texture;
      sphere.material.needsUpdate = true;
    });
  }
});

// Add button to open 360 generator
const generateBtn = document.createElement('button');
generateBtn.textContent = 'Generate 360 Image';
generateBtn.addEventListener('click', () => generatorModal.open());
// Add to your UI

// Update auth modal to open profile
modal.querySelector('[data-auth-open="profile"]').addEventListener('click', () => {
  profileModal.open();
});
```

## Example Prompts

### Historical Myanmar Locations

```javascript
// 1885 မန်းလေးမြို့
const prompt1885Mandalay = `Create a highly detailed, photorealistic 360-degree equirectangular panoramic image of Mandalay, Myanmar in 1885.

Environment Details:
- Time of day: Golden hour (late afternoon) with warm, soft lighting
- Weather: Clear sky with gentle clouds
- Atmosphere: Peaceful, serene, with a sense of historical authenticity
- Architecture: Traditional Burmese architecture, wooden buildings, pagodas, Mandalay Palace walls
- People: Locals in traditional clothing from 1885, monks in robes, horse-drawn carriages
- Landscape: Dusty roads, traditional markets, teak wood houses, palm trees
- Colors: Warm earth tones, golden sunlight, rich cultural colors of red, gold, and brown

Technical Requirements:
- Seamless 360-degree equirectangular projection (2:1 aspect ratio)
- Ultra-high resolution, photorealistic quality
- No visible seams or distortions
- Include fine details in all directions
- Cinematic lighting with depth and dimension

Style: Photorealistic, historically accurate, immersive, cinematic`;

// Ancient Bagan
const promptBagan = `Create a highly detailed, photorealistic 360-degree equirectangular panoramic image of Ancient Bagan, Myanmar during its golden age (11th-13th century).

Environment Details:
- Time of day: Sunrise with golden light illuminating the temples
- Weather: Clear, dry season with slight morning mist
- Atmosphere: Spiritual, awe-inspiring, ancient and majestic
- Architecture: Thousands of ancient Buddhist temples and pagodas stretching to the horizon, various sizes and styles
- People: Monks in saffron robes, pilgrims, locals carrying offerings
- Landscape: Sandy plains, scattered acacia trees, hot air shimmering
- Colors: Golden temple spires, red brick structures, earthy tones, warm sunrise colors

Technical Requirements:
- Seamless 360-degree equirectangular projection (2:1 aspect ratio)
- Ultra-high resolution, photorealistic quality
- No visible seams or distortions
- Include fine architectural details
- Cinematic lighting with long shadows

Style: Photorealistic, historically accurate, immersive, cinematic`;
```

## Error Handling

The system includes comprehensive error handling:

```javascript
try {
  const result = await generate360Image('1885 မန်းလေးမြို့', userId);
  if (result.success) {
    // Success - use the image
  } else {
    // Handle error
    console.error('Generation failed:', result.error);
  }
} catch (error) {
  // Network or API errors
  console.error('Error:', error.message);
}
```

## Performance Considerations

1. **Image Size**: 360 panoramas can be large. Consider:
   - Compressing images before upload
   - Using Cloudinary's transformation features for different sizes
   - Implementing lazy loading

2. **API Limits**: 
   - CometAPI has rate limits
   - Implement retry logic with exponential backoff
   - Show loading states to users

3. **Caching**:
   - Cache generated prompts
   - Cache frequently accessed locations
   - Use Supabase for storing user preferences

## Security Considerations

1. **API Keys**:
   - Never expose API keys in client-side code in production
   - Use environment variables
   - Consider server-side proxies for API calls

2. **User Data**:
   - Validate all user inputs
   - Sanitize location names before saving
   - Implement proper authentication

3. **Cloudinary**:
   - Use signed uploads for production
   - Restrict upload folders
   - Set appropriate access controls

## Testing

### Manual Testing

1. Open the app in a browser
2. Log in with Supabase
3. Click "Generate 360 Image"
4. Enter a location description (e.g., "1885 မန်းလေးမြို့")
5. Wait for generation to complete
6. Verify the image appears in the viewer
7. Check "My Locations" in profile to see the saved location

### Automated Testing

```javascript
// Test CometAPI utilities
import { generateText, generateImage } from '/src/utils/cometapi.js';

describe('CometAPI', () => {
  test('generateText returns valid response', async () => {
    const text = await generateText('Hello');
    expect(text).toBeTruthy();
    expect(typeof text).toBe('string');
  });

  test('generateImage returns base64 data', async () => {
    const imageData = await generateImage('A red circle');
    expect(imageData).toBeTruthy();
    expect(typeof imageData).toBe('string');
    expect(imageData.length).toBeGreaterThan(100);
  });
});
```

## Deployment

### Vercel Deployment

1. Set all environment variables in Vercel dashboard
2. Deploy the app
3. Test the 360 generation feature
4. Monitor API usage and performance

### Environment Variables in Vercel

```
# In Vercel dashboard:
# Settings -> Environment Variables

VITE_COMETAPI_KEY=your-cometapi-key
VITE_CLOUDINARY_CLOUD_NAME=your-cloud-name
VITE_CLOUDINARY_API_KEY=your-api-key
VITE_CLOUDINARY_API_SECRET=your-api-secret
```

## Troubleshooting

### Common Issues

1. **CometAPI Errors**
   - Check your API key is valid
   - Verify you have sufficient credits
   - Check the API status at [https://status.cometapi.com](https://status.cometapi.com)

2. **Cloudinary Errors**
   - Verify your credentials
   - Check upload preset exists
   - Ensure you have sufficient storage

3. **Supabase Errors**
   - Verify table exists
   - Check Row Level Security (RLS) policies
   - Ensure user is authenticated

4. **CORS Issues**
   - Configure CORS in Cloudinary
   - Check Vercel domain settings

### Debug Mode

Enable debug logging:

```javascript
// In your code
const originalGenerate = generate360Image;
generate360Image = async (...args) => {
  console.log('Generating 360 image with args:', args);
  const start = Date.now();
  const result = await originalGenerate(...args);
  console.log('Generation completed in', Date.now() - start, 'ms');
  console.log('Result:', result);
  return result;
};
```

## Future Enhancements

1. **Prompt Optimization**: Fine-tune prompts for better 360 image quality
2. **Batch Generation**: Generate multiple variations of the same location
3. **Collaboration**: Allow users to share their generated locations
4. **AI Enhancement**: Use AI to improve generated images (super-resolution, etc.)
5. **AR Integration**: View generated 360 images in AR mode
6. **Historical Accuracy**: Add historical fact-checking to prompts
7. **Multi-language Support**: Support prompts in multiple languages
8. **Custom Styles**: Allow users to choose artistic styles for generation

## References

- [CometAPI Documentation](https://apidoc.cometapi.com/)
- [Cloudinary Documentation](https://cloudinary.com/documentation)
- [Supabase Documentation](https://supabase.com/docs)
- [Three.js Documentation](https://threejs.org/docs/)
- [8thWall Documentation](https://docs.8thwall.com/)

## Support

For issues with:
- **CometAPI**: Contact [CometAPI Support](https://api.cometapi.com/support)
- **Cloudinary**: Contact [Cloudinary Support](https://support.cloudinary.com/)
- **Supabase**: Contact [Supabase Support](https://supabase.com/support)
- **This Integration**: Check the repository issues or create a new one
