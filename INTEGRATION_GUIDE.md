# 360 Generator Integration Guide

## Quick Setup (3 Steps Only)

### Step 1: Add Import to app.js
**File:** `src/app.js`  
**Line:** ~7 (after existing imports)

**Add this line:**
```javascript
import { setup360Generator } from './integrations/setup360Generator.js';
```

**Before:**
```javascript
import tourPanoramaUrl from './assets/shot-panoramic-composition-living-room.jpg?url'

window.THREE = THREE
```

**After:**
```javascript
import tourPanoramaUrl from './assets/shot-panoramic-composition-living-room.jpg?url'
import { setup360Generator } from './integrations/setup360Generator.js'

window.THREE = THREE
```

---

### Step 2: Initialize 360 Generator
**File:** `src/app.js`  
**Location:** After `createAuthModal` definition (around line 127)

**Add these 4 lines:**
```javascript
// Initialize 360 Generator
const _360Generator = setup360Generator({
  getSession: () => currentSession
});
```

**Before:**
```javascript
  if (supabase) {
    supabase.auth.getSession().then(({data}) => fetchProfile(data.session))
    supabase.auth.onAuthStateChange((_event, session) => fetchProfile(session))
  }

  return {open, getSession: () => currentSession, getProfile: () => currentProfile}
}
```

**After:**
```javascript
  // Initialize 360 Generator
  const _360Generator = setup360Generator({
    getSession: () => currentSession
  });

  if (supabase) {
    supabase.auth.getSession().then(({data}) => fetchProfile(data.session))
    supabase.auth.onAuthStateChange((_event, session) => fetchProfile(session))
  }

  return {open, getSession: () => currentSession, getProfile: () => currentProfile}
}
```

---

### Step 3: Make Sphere Accessible
**File:** `src/app.js`  
**Location:** In `start360TourMode` function, after sphere creation (around line 340)

**Add this line:**
```javascript
window.sphere = sphere;  // Make sphere accessible for 360 generator
```

**Before:**
```javascript
const sphere = new THREE.Mesh(new THREE.SphereGeometry(500, 96, 64), new THREE.MeshBasicMaterial({map: texture, side: THREE.BackSide}))
scene.add(sphere)

let yaw = 0
```

**After:**
```javascript
const sphere = new THREE.Mesh(new THREE.SphereGeometry(500, 96, 64), new THREE.MeshBasicMaterial({map: texture, side: THREE.BackSide}))
scene.add(sphere)

window.sphere = sphere;  // Make sphere accessible for 360 generator

let yaw = 0
```

---

## That's It! ✅

After these 3 simple changes:

1. ✅ **"Generate 360 Image"** button will appear in Tour Mode menu
2. ✅ **"Generate New 360 Image"** button will appear in Profile → My Locations
3. ✅ **Modal** will open when clicking either button
4. ✅ **Text input** will work for entering locations like "1885 မန်းလေးမြို့"
5. ✅ **Generated images** will load into the 360 viewer
6. ✅ **My Locations** will show all saved 360 images

---

## Alternative: Use Patch File

If you prefer, you can apply the patch file:

```bash
# From project root
git apply app.js.patch
```

---

## Verification

After making the changes:

1. **Check browser console** for errors
2. **Refresh the page**
3. **Enter 360 Tour Mode**
4. **Look for "Generate 360 Image" button** in the actions bar
5. **Click Profile → My Locations**
6. **Look for "Generate New 360 Image" button** in the footer

---

## Troubleshooting

### If buttons don't appear:
1. Check browser console for JavaScript errors
2. Make sure all files exist:
   - `src/integrations/setup360Generator.js`
   - `src/components/360Generator.js`
   - `src/components/Profile.js`
   - `src/utils/cometapi.js`
   - `src/utils/cloudinary.js`
   - `src/services/360ImageService.js`

### If modal doesn't open:
1. Check that `window._360Generator` exists
2. Check that `currentSession` is available
3. Make sure user is logged in

### If image doesn't load:
1. Make sure `window.sphere` is set
2. Check that you're in 360 Tour Mode
3. Verify the generated image URL is valid

---

## Files Required

Make sure these files exist in your project:

```
src/
├── integrations/
│   └── setup360Generator.js      ✅ Required
├── components/
│   ├── 360Generator.js            ✅ Required
│   └── Profile.js                 ✅ Required
├── utils/
│   ├── cometapi.js                ✅ Required
│   └── cloudinary.js              ✅ Required
├── services/
│   └── 360ImageService.js         ✅ Required
└── app.js                        ✅ Modified (3 changes)
```

---

## Environment Variables

Make sure these are set in your `.env` or Vercel dashboard:

```env
VITE_COMETAPI_KEY=your-cometapi-key
VITE_CLOUDINARY_CLOUD_NAME=your-cloud-name
VITE_CLOUDINARY_API_KEY=your-api-key
VITE_CLOUDINARY_API_SECRET=your-api-secret
VITE_SUPABASE_URL=your-supabase-url
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
```

---

## Database Setup

Run this SQL in Supabase:

```sql
-- From docs/sql/user_locations_table.sql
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
```

---

## Need Help?

If you're still having issues, let me know:
- What error messages you see in the browser console
- Which buttons are missing
- What happens when you click the buttons

I can help you debug step by step!
