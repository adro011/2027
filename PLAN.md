# 3D Interactive Website - Project Plan

## Overview
Build a modern, performant 3D interactive website using Three.js and vanilla JavaScript. Features a rotating 3D scene with camera controls, lighting, materials, and responsive interactions.

## Tech Stack
- **3D Engine:** Three.js (r158+)
- **Language:** JavaScript (ES6+ modules)
- **Bundler:** Vite
- **Styling:** CSS3 (custom properties)
- **Controls:** OrbitControls (Three.js addon)

## Project Structure
```
3d-interactive-website/
├── index.html
├── package.json
├── vite.config.js
├── vercel.json
├── PLAN.md
├── README.md
├── DEPLOY.md
├── .gitignore
├── .env.example
├── src/
│   ├── main.js          # Entry point / scene init
│   ├── scene.js         # Three.js scene, camera, renderer
│   ├── objects.js       # 3D objects, geometries, materials
│   ├── lights.js        # Lighting setup
│   ├── controls.js      # OrbitControls, pointer events
│   ├── animation.js     # Render loop, animations
│   ├── styles.css       # Global styles
│   ├── auth.css         # Auth panel styling
│   ├── account.css      # Account panel styling
│   ├── supabase.js      # Supabase client initialization
│   ├── auth.js          # Sign in / sign up / sign out helpers
│   ├── accounts.js      # Profile / email / password / delete account helpers
│   ├── projectApi.js    # Save/fetch project records in Supabase
│   ├── authUI.js        # Auth UI event wiring
│   └── accountUI.js     # Account UI event wiring
│   └── assets/
│       ├── models/
│       ├── textures/
│       └── fonts/
├── supabase/
│   ├── schema.sql       # projects table + RLS
│   └── profiles.sql     # profiles table + auto-trigger
└── public/
    └── favicon.ico
```

## Milestones

### Phase 1: Setup & Boilerplate (Day 1)
- [ ] Initialize project with Vite + Three.js
- [ ] Create HTML shell with canvas container
- [ ] Configure basic CSS (full-screen, overflow hidden)
- [ ] Set up ESLint/Prettier
- [ ] Configure Vercel deploy (vercel.json)

### Phase 2: Core 3D Scene (Day 2-3)
- [ ] Initialize Three.js Scene, PerspectiveCamera, WebGLRenderer
- [ ] Add OrbitControls for mouse/touch interaction
- [ ] Implement render loop (requestAnimationFrame)
- [ ] Handle window resize
- [ ] Add ambient + directional light
- [ ] Add a basic geometry (torus knot / sphere / box)

### Phase 3: Interactivity (Day 4-5)
- [ ] Pointer move → object rotation / hover effects
- [ ] Click → object selection / material change
- [ ] Scroll → camera zoom or scene progress
- [ ] UI overlay (HTML buttons over canvas)

### Phase 4: Auth & Supabase (Day 6)
- [ ] Supabase schema (projects, profiles tables)
- [ ] Supabase client + auth helpers (sign in / up / out)
- [ ] Auth UI panel (sign in / sign up)
- [ ] Account UI panel (profile, email, password, delete)
- [ ] Project recording to Supabase after deploy

### Phase 5: Polish & Assets (Day 7)
- [ ] Load GLTF model with GLTFLoader
- [ ] Add environment map / HDR lighting
- [ ] Post-processing (optional: UnrealBloomPass)
- [ ] Mobile responsive (touch gestures, reduced particle count)
- [ ] Performance stats (Stats.js)

### Phase 6: Deploy (Day 8)
- [ ] Build for production (`npm run build`)
- [ ] Deploy to Vercel (`vercel --prod`)
- [ ] Add README with setup instructions

## Key Features
- Rotating 3D object with smooth interpolation
- Mouse drag to rotate, scroll to zoom
- Responsive canvas (fits viewport)
- HTML UI layered on top of WebGL canvas
- Fallback message if WebGL unsupported
- Email/password sign in / sign up
- Account profile management
- Project records stored in Supabase
- Vercel deployment config

## Dependencies
```json
{
  "dependencies": {
    "three": "^0.164.0",
    "@supabase/supabase-js": "^2.45.0"
  },
  "devDependencies": {
    "vite": "^5.3.0",
    "eslint": "^8.57.0",
    "prettier": "^3.3.0"
  },
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview",
    "lint": "eslint src --ext js --fix",
    "format": "prettier --write ."
  }
}
```

## Success Criteria
- 60 FPS on desktop and mobile
- Loads in < 3 seconds on 4G
- Accessible keyboard controls
- Graceful degradation on older GPUs
