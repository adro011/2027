## Vercel + Supabase + Sign-in Setup

This project now includes:

1. **Vercel deployment** (`vercel.json`)
2. **Supabase database schema** (`supabase/schema.sql`) — records deployed projects
3. **Supabase Auth** — email/password sign in / sign up / sign out
4. **Account management** — profile, email, and password updates (`supabase/profiles.sql`). Account deletion requires a trusted server-side admin endpoint and is unavailable in this repository.
5. **Project recording** — after deploy, save your Vercel URL to Supabase

---

### 1. Supabase Setup

1. Create a project at [supabase.com](https://supabase.com)
2. Go to **SQL Editor** and run the contents of `supabase/schema.sql`
3. Go to **SQL Editor** and run the contents of `supabase/profiles.sql` (after schema.sql)
4. Go to **Project Settings → API** and copy:
   - Project URL → `VITE_SUPABASE_URL`
   - Project API Key (anon public) → `VITE_SUPABASE_ANON_KEY`
5. Copy `.env.example` to `.env` and fill in your keys:

```bash
cp .env.example .env
```

Then edit `.env`:
```
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key
```

6. Install dependencies:

```bash
npm install
```

---

### 2. Vercel Deployment

1. Install the Vercel CLI:

```bash
npm i -g vercel
```

2. Log in:

```bash
vercel login
```

3. Deploy:

```bash
vercel
```

4. Follow the prompts to link the project. Your site will get a URL like  
   `https://3d-interactive-website.vercel.app`

5. (Optional) Connect a GitHub repo for automatic deploys via the Vercel dashboard.

---

### 3. Sign-in Flow

- Click **Sign in** on the UI overlay to open the auth panel
- Sign in with email/password (or sign up first)
- Once signed in, the **Account** button appears
- Click **Account** to open profile, email, password, and project settings. Account deletion stays unavailable until a trusted server-side admin endpoint exists.
- Click **Save Project to Supabase** to record your Vercel URL in the `projects` table
- Click **Sign out** to end the session

---

### 4. Full Local Dev Workflow

```bash
# Install dependencies
npm install

# Create .env with your Supabase keys (copy from .env.example)
cp .env.example .env
# Edit .env with your actual Supabase URL and anon key

# Start dev server
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview

# Deploy to Vercel
vercel --prod
```

---

### File Reference

| File | Purpose |
|------|---------|
| `vercel.json` | Vercel build & route config |
| `supabase/schema.sql` | SQL to create `projects` table + RLS policies |
| `supabase/profiles.sql` | SQL to create `profiles` table + auto-profile trigger |
| `.env.example` | Template for Supabase env vars (copy to `.env`) |
| `.gitignore` | Git ignore rules |
| `src/supabase.js` | Supabase client initialization |
| `src/auth.js` | Sign in / sign up / sign out helpers |
| `src/projectApi.js` | Save/fetch project records in Supabase |
| `src/accounts.js` | Profile / email / password / delete account helpers |
| `src/auth.css` | Auth panel styling |
| `src/authUI.js` | Auth UI event wiring |
| `src/account.css` | Account panel styling |
| `src/accountUI.js` | Account UI event wiring |
| `index.html` | Updated to include auth + account panels |

