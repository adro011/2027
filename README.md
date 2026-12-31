# 3D Interactive Website

A minimal, performant 3D interactive website built with [Three.js](https://threejs.org/) and [Vite](https://vitejs.dev/).

## Features
- Rotating 3D torus knot with ring orbit
- OrbitControls (drag to rotate, scroll to zoom)
- Ambient, directional, spot, and hemisphere lighting
- Shadows and fog
- Responsive canvas
- HTML UI overlay
- ACESFilmic tone mapping
- Supabase Auth (sign in / sign up / sign out)
- Account profile management
- Project records stored in Supabase
- Vercel deployment ready

## Getting Started

```bash
# Install dependencies
npm install

# Copy env example and fill in your Supabase keys
cp .env.example .env

# Start dev server
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview

# Deploy to Vercel
vercel --prod
```

## Project Structure

```
src/
  main.js        # Entry point
  scene.js       # Three.js scene, camera, renderer
  objects.js     # 3D objects and materials
  lights.js      # Lighting setup
  controls.js    # OrbitControls and UI events
  animation.js   # Render loop
  styles.css     # Global styles
  supabase.js    # Supabase client
  auth.js        # Auth helpers
  accounts.js    # Account helpers
  projectApi.js  # Project CRUD
  authUI.js      # Auth UI
  accountUI.js   # Account UI
```

## License

MIT
