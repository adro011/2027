# The Wishing Sky — 2027

A cinematic New Year experience built with Vite, Three.js, Canvas 2D, and the Web Audio API.

## Experience

- Five scroll-led scenes: welcome, companion, wishbox, lantern release, and New Year finale.
- A responsive midnight sky, a glowing 3D Fanush, pooled canvas particles, fireworks, and a small wishing companion.
- Optional synthesized ambient music and sound effects. Audio is off until the visitor enables it.
- Anonymous wishes are saved in the current browser's `localStorage`. The archive passcode is a casual screen only; it is not server-side access control, and wishes are not uploaded or shared.
- Supabase auth, profiles, and project records remain available when the deployment has valid Supabase environment variables.

## Local development

```bash
npm install
Copy-Item .env.example .env
# Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env when auth/project sync is needed.
npm run dev
```

Build and preview:

```bash
npm run build
npm run preview
```

Without Supabase variables, the experience and local wish archive still work. Auth and project sync show an unavailable state instead of connecting to a fake backend. No wish table or database migration is required. Account deletion needs a trusted server-side Supabase admin endpoint; this repository does not provide one, so the account UI reports that deletion is unavailable.

## Structure

- `index.html` — five scenes and preserved auth/account panels.
- `app.js` — one Canvas 2D animation loop, particle/firework simulation, wish/archive interactions, and opt-in audio.
- `styles.css` — visual system and responsive/accessibility rules.
- `src/` — existing Three.js lantern depth layer and Supabase auth/account/project modules.
- `supabase/` — existing project/profile SQL; no wish archive schema is used.
