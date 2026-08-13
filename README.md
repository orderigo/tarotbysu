# 8th Wall Magic Portal

This project uses 8th Wall SLAM tracking with three.js to pin a Dr. Strange-inspired magic portal into the real world. Users can place the portal on the ground and walk through it to experience an immersive 3D world.

![Virtual cube aligned to the floor of a room](./public/preview.jpg)

## Idea Plan

### Vision

Create an AR experience where users can place and interact with a magical portal in their real-world environment.

### Experience Flow

1. **SLAM placement** - 8th Wall world tracking anchors the portal in front of the user.
2. **Magic portal reveal** - Animated door opens as the user approaches.
3. **Portal entry** - Walking through the portal threshold transports the user into a 3D world.

### Milestones

- **MVP 1 - Portal Placement**: Build a SLAM-anchored animated portal with ground placement.
- **MVP 2 - World Entry**: Enable walking through the portal to enter a 3D world.
- **MVP 3 - World Customization**: Add ability to customize the portal world content.
- **MVP 4 - Spatial Interaction**: Add raycasting and hand/tap interactions.

## Current Prototype

- Animated door portal is created in `src/threejs-scene-init.js`.
- The Portal UI is created in `src/app.js` and styled in `src/index.css`.
- Tap the AR canvas to select a ground point and place the portal.
- Walk through the portal threshold with the phone to enter the 3D world.


## Portal Entry Technology Recommendation

For this project, use a **hybrid rendering strategy**:

1. **MVP / broad phone support: 360 image or 360 video skybox.** This is the best first step for a web-based 8th Wall experience because it loads quickly, works on more phones, and makes the “walk through the portal” interaction feel immediate.
2. **Premium location mode: Gaussian splatting / point-cloud-style 3D capture.** Gaussian splats are the better latest-generation technique when you need realistic depth, parallax, reflections, and a stronger sense of physically standing in the place. Use it for hero destinations after performance testing and optimization.
3. **Fallback: lightweight mesh + hotspots.** For slower devices, keep the 360 skybox and add simple 3D hotspot markers rather than forcing a heavy full-scene reconstruction.

### Why not point cloud only?

Traditional point clouds can look sparse on mobile and often need custom shaders, large files, and careful occlusion handling. Gaussian splatting is generally the more modern choice for photoreal reconstructed places, while a 360 skybox remains the safest first implementation for WebAR performance.


## Portal Improvement Brainstorm

- **Auto-fit doorway mode**: keep the new 2x default portal size, then let the app gently resize the portal based on detected floor distance so it feels like a believable human-scale doorway on different devices.
- **Guided placement preview**: show a translucent landing ring before the portal appears, with “too close,” “too far,” and “good spot” feedback to reduce awkward placement.
- **Depth-aware threshold effects**: add a stronger rim glow, wind particles, and audio swell as the camera approaches the entry radius so users understand when walking forward will transition into the destination.
- **Destination-specific portal skins**: vary rune shapes, particle colors, ambient sounds, and pedestal textures for Bagan, Kyoto, and Machu Picchu instead of changing only the inner card color.
- **Agent-led discovery prompts**: after each destination change, surface 2–3 tappable question chips such as “What should I notice first?” or “Teach me a local etiquette tip.”
- **Performance quality tiers**: detect device capability and choose between Gaussian splat, 360 skybox, or hotspot-only mode automatically.

### Walk-through Behavior Implemented

The prototype now detects when the phone camera gets close to the portal. When the user physically walks forward through the portal threshold, the app shows the 3D world content. When the user walks back out, the 3D world hides and the AR portal remains anchored in the real world.

### SLAM + Computer Vision Portal Stability

The portal combines 8th Wall world tracking with a production-oriented tracking confidence guard so visitors can physically walk into the portal without letting a low-confidence pose trigger a bad transition. The app samples camera pose motion over a rolling window, scores motion jitter and speed, debounces tracking-state changes, and exposes stable, recovering, or limited states.

When tracking confidence drops, the portal gives the visitor recovery guidance and blocks entry while tracking is limited. A recenter control lets the visitor place the portal back in front of the camera after relocation or drift.

Production hardening checklist:

- Wire vendor-level 8th Wall tracking-status callbacks into the same `portal-tracking-change` event shape when the deployed workspace exposes them.
- Use image targets, VPS, or cloud/localization anchors for destinations that require repeatable real-world placement.
- Add depth/occlusion where supported so the doorway blends with real geometry.
- Keep 360 or optimized Gaussian splat content as the first inside-portal renderer, then stream heavier assets only after stable tracking is detected.
- Log anonymized tracking-state transitions to analytics so thresholds can be tuned from device-field data.

## Usage

1. Install dependencies: `npm install`
2. Start the dev server: `npm run serve`
3. To connect to a mobile device, follow [8th Wall's testing instructions](https://8th.io/test-on-mobile).
4. Open the experience on a supported mobile browser and allow camera access.


## Supabase ချိတ်ဆက်နည်း

ဒီ prototype မှာ Supabase ကို frontend ကနေ `VITE_SUPABASE_URL` နဲ့ `VITE_SUPABASE_ANON_KEY` သုံးပြီး ချိတ်ထားပါတယ်။ 360 Tour Mode menu ထဲက Login ခလုတ်က Account Sign in / Sign up modal ကိုဖွင့်ပြီး Supabase Auth email/password နဲ့ Login/Signup လုပ်နိုင်ပါတယ်။ Profile ခလုတ်က logged-in user ရဲ့ `profiles` table အချက်အလက်ကို ပြတဲ့ Profile modal ကိုဖွင့်ပေးပါတယ်။

### 1. Supabase project တစ်ခုဖန်တီးပါ

1. [Supabase](https://supabase.com/) မှာ project အသစ်တစ်ခုဖန်တီးပါ။
2. Dashboard ထဲက **Authentication > Providers > Email** မှာ Email provider ကို enable လုပ်ပါ။
3. **Project Settings > API** ထဲက Project URL နဲ့ anon public key ကို copy လုပ်ပါ။

### 2. Environment variables ထည့်ပါ

`.env.example` ကို `.env.local` အဖြစ် copy လုပ်ပြီး project URL / anon key ထည့်ပါ။

```bash
cp .env.example .env.local
```

`.env.local` ထဲမှာ ဒီလိုထားပါ။

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-public-anon-key
```


### 3. Supabase tables/RLS policy ထည့်ပါ

Supabase Dashboard > **SQL Editor** ထဲမှာ `docs/supabase-setup.sql` ထဲက SQL ကို run ပါ။ အဲ့ဒီ SQL က:

- `profiles` table ဖန်တီးပြီး signup user တွေအတွက် profile auto-create လုပ်ပေးပါတယ်။
- `portal_worlds` table ကို future portal world config တွေအတွက် ဖန်တီးထားပါတယ်။
- Row Level Security policies တွေထည့်ပြီး logged-in user / editor / admin role အလိုက် read/write ခွင့်သတ်မှတ်ပေးပါတယ်။

### 4. ပထမဆုံး admin user သတ်မှတ်ပါ

App ကနေ Signup လုပ်ပြီးနောက် SQL Editor မှာ ကိုယ့် email ကို admin role ပြောင်းပါ။

```sql
update public.profiles
set role = 'admin'
where email = 'you@example.com';
```



### AR Object Placement အန္တရာယ် Admin Panel

AR Object Placement ကို modern card UI ပြီး object တိုတေရာပေါ် preview image ပြီးလိုပြီးမှာပထမဆုံး affiliate link အပြင်းလုပ်ပါ။ Admin panel ကို အပြင်းအတွင်းသလို သလိုတွေလုပ်တာနဲ့ ပြီးတာနဲ့ `#admin` route ကို ပြီးပေါ် ပြီးပောနိုင်ပါတယ်။

- App URL ကို `#admin` အပြင်းမှလုပ်ပါ။ (မျ္ `https://your-app.example/#admin`)
- `src/app.js` ကို `ADMIN_EMAIL` အပြင်း email ပြီး sign in လုပ်ပာာပါမှ ပြီးပြီးမယ်။
- 3D object (GLB/GLTF) URL, image preview URL နဲ့ affiliate buy link အပြင်းပြီးလုပ်ပါ။
- Object တိုတေရာပေါ် card grid ကိုပြီးလိုပြီးမှာပထမဆုံးသတ်မှတ်ပါတယ်။

Supabase `ar_objects` table ကို `preview_image_url` column အပြင်းပြီးလုပ်ပါ။ Existing installs ကို `docs/sql/ar_objects_preview_image.sql` အပြင်း run လုပ်ပါ။

Future portal world config save/load features တွေအတွက် user တွေကို `editor` role ပေးနိုင်ပါတယ်။

```sql
update public.profiles
set role = 'editor'
where email = 'editor@example.com';
```

### 5. 360 image generation Edge Function deploy လုပ်ပါ

360 Generate Image workflow က browser ကနေ CometAPI / Cloudinary ကိုတိုက်ရိုက်မခေါ်တော့ဘဲ Supabase Edge Function `generate-360-image` ကိုသုံးပါတယ်။ ဒါကြောင့် CometAPI key, Cloudinary upload preset နဲ့ service role key တွေကို Supabase secrets အဖြစ်ထားပါ။ အသေးစိတ်ကို `docs/supabase-edge-function-360-generation.md` မှာကြည့်နိုင်ပါတယ်။

```bash
supabase secrets set \
  COMETAPI_KEYS="primary-cometapi-key,secondary-cometapi-key" \
  SNAPGEN_API_KEY=your-snapgen-api-key \
  CLOUDINARY_CLOUD_NAME=your-cloud-name \
  CLOUDINARY_UPLOAD_PRESET=your-unsigned-upload-preset \
  SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
supabase functions deploy generate-360-image
```

`COMETAPI_KEYS` ကို comma/newline separated multiple keys အဖြစ်ပေးနိုင်ပြီး `COMETAPI_KEY` single key mode ကိုလည်း support လုပ်ထားပါတယ်။ CometAPI image generation မအောင်မြင်တဲ့အခါ `SNAPGEN_API_KEY` ရှိရင် Snapgen `nano-banana-pro` ကို fallback အနေနဲ့သုံးပါမယ်။

### 6. App ကို run ပါ

```bash
npm install
npm run serve
```

360 Tour Mode ရောက်တဲ့အခါ **Menu Control > Login** ကိုနှိပ်ပြီး Login/Signup လုပ်ပါ။ ပြီးရင် **Menu Control > Profile** ကိုနှိပ်ပြီး Supabase `profiles` table က profile အချက်အလက်ကို ကြည့်နိုင်ပါတယ်။


### Gemini Live AI Voice Agent

The AR portal shows a Gemini Live AI Voice Agent panel after the visitor enters the portal world. Tap **Start Voice** inside the portal and allow microphone access to stream 16 kHz PCM microphone audio through the Supabase Edge Function proxy and play 24 kHz PCM spoken responses.

For Vercel deployments, configure only the public `VITE_` values needed by the browser:

```env
VITE_VERTEX_LIVE_PROXY_URL=https://lbgltzyqlmrwgxrewzuc.supabase.co/functions/v1/vertex-gemini-live
VITE_VERTEX_PROJECT_ID=absolute-seer-399419
VITE_VERTEX_LOCATION=us-central1
VITE_GEMINI_LIVE_MODEL=gemini-live-2.5-flash-native-audio
```

Do **not** add Google service-account JSON, Google OAuth tokens, or Gemini API keys to Vercel for Voice Agent mode. Those credentials belong only in Supabase secrets because the browser connects to the Supabase proxy, not directly to Gemini Live.

For Supabase, set the server-side Vertex AI secrets before deploying the function:

```bash
supabase secrets set \
  GOOGLE_CLOUD_PROJECT=absolute-seer-399419 \
  GOOGLE_CLOUD_LOCATION=us-central1 \
  GOOGLE_SERVICE_ACCOUNT_JSON='{"type":"service_account","project_id":"absolute-seer-399419",...}'

supabase functions deploy vertex-gemini-live --no-verify-jwt
```

`VITE_GEMINI_API_KEY` and `VITE_GEMINI_LIVE_EPHEMERAL_TOKEN` are not used by the current Vertex AI proxy path. If the panel still switches back to **Disconnected**, first open the HTTPS proxy URL; `{"ok":true}` only confirms the non-WebSocket route is deployed. Then check Supabase logs for WebSocket requests with `connection: Upgrade`; `GET | 502` there means the WebSocket upgrade path is still failing or the deployed function is not the latest version. See `docs/vertex-ai-gemini-live-proxy.md` for the full checklist.


## Deployment

Create a production build with `npm run build`, which outputs the app to the `dist` folder. Publish the generated files to your preferred static host.

## Notes

This project relies on the [8th Wall Engine](https://www.npmjs.com/package/@8thwall/engine-binary), [XRExtras](https://www.npmjs.com/package/@8thwall/xrextras), and [Landing Page](https://www.npmjs.com/package/@8thwall/landing-page), which are loaded as script tags in `index.html`.
