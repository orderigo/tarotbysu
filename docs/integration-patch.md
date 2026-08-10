# Integration Patch for app.js

To enable both **Option A (Tour Mode Generate button)** and **Option B (Profile My Locations)**, add the following to your `app.js`:

## Step 1: Add Import at the Top

Add this import statement after the existing imports:

```javascript
// Add this after the existing imports at the top of app.js
import { setup360Generator } from './integrations/setup360Generator.js';
```

## Step 2: Initialize 360 Generator

Add this code after the `authModal` creation (around line 150-200):

```javascript
// Initialize 360 Generator (add after authModal creation)
const _360Generator = setup360Generator({
  getSession: () => currentSession
});

// Make sphere accessible globally for image loading
window.sphere = sphere;
```

## Complete Example

Here's what your modified `app.js` should look like (partial):

```javascript
// app.js is the main entry point for the SLAM-tracked Magic Portal app.

import {initScenePipelineModule} from './threejs-scene-init'
import * as THREE from 'three'
import {startPagodaTour} from './babylon-pagoda-tour'
import {createClient} from '@supabase/supabase-js'
import tourPanoramaUrl from './assets/shot-panoramic-composition-living-room.jpg?url'
// ADD THIS IMPORT:
import { setup360Generator } from './integrations/setup360Generator.js';

window.THREE = THREE

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY
const supabase = SUPABASE_URL && SUPABASE_ANON_KEY ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null

// ... existing code ...

const authModal = createAuthModal({
  onAuthChange: ({session, profile}) => {
    const loginButton = overlay.querySelector('[data-auth-open="login"]')
    const profileButton = overlay.querySelector('[data-auth-open="profile"]')
    loginButton.textContent = session ? 'Account' : 'Login'
    profileButton.textContent = profile?.email ? `Profile (${profile.email})` : 'Profile'
  },
});

// ADD THIS AFTER authModal creation:
const _360Generator = setup360Generator({
  getSession: () => currentSession
});

// Make sphere accessible globally for image loading
window.sphere = sphere;

// ... rest of existing code ...
```

## Alternative: Quick Integration

If you don't want to modify `app.js`, you can add this to your `index.html`:

```html
<script type="module">
  import { setup360Generator } from './src/integrations/setup360Generator.js';
  
  // Wait for app to load
  setTimeout(() => {
    const _360Generator = setup360Generator({
      getSession: () => window.currentSession || null
    });
    window._360Generator = _360Generator;
  }, 2000);
</script>
```

## Verification

After adding the integration, you should see:

1. **In Tour Mode:** A new "Generate 360 Image" button in the actions bar
2. **In Profile:** A new "Generate New 360 Image" button in the footer
3. **Modal:** When clicking either button, a modal appears with:
   - Input field for location description
   - Generate button
   - Status messages
   - My Locations list

## Troubleshooting

### If buttons don't appear:
1. Check browser console for errors
2. Make sure the import path is correct
3. Verify that `app.js` is being loaded
4. Check that the tour mode overlay exists

### If image doesn't load in viewer:
1. Make sure you're in 360 Tour Mode
2. Check that `window.sphere` is set
3. Verify the image URL is valid
4. Check browser console for loading errors

### If generation fails:
1. Verify CometAPI key is set in environment variables
2. Check Cloudinary credentials
3. Test API endpoints directly

## Testing

1. Open the app in browser
2. Enter 360 Tour Mode
3. Click "Generate 360 Image" button
4. Enter: `1885 မန်းလေးမြို့`
5. Click "Generate 360 Image"
6. Wait for generation (30-60 seconds)
7. View result in 360 viewer
8. Click Profile → My Locations to see saved images

## Files Modified

- `src/app.js` - Added import and initialization
- No other files need to be modified

## Notes

- The integration automatically waits for the tour mode to be ready
- Both Option A and Option B are enabled by default
- The Profile button is enhanced to use our custom modal
- All generated images are saved to My Locations
