# QuadMart — College Marketplace MVP

A private, college-exclusive peer-to-peer marketplace for verified students, built with React, Vite, TypeScript, Tailwind CSS, FastAPI, and Supabase (Auth, PostgreSQL, Realtime, Storage).

## Architecture

- **`frontend/`**: React + Vite + TypeScript + Tailwind CSS + TanStack Query + React Router.
  - Design system tokens and dark-first obsidian UI follow [`ui/quadmart_design_system.md`](ui/quadmart_design_system.md).
  - Includes automatic fallback to **Local Demo Mode** when `VITE_SUPABASE_URL` is not configured, allowing immediate local exploration and testing.
- **`api/`**: FastAPI Python serverless backend (for Vercel) handling email-domain allow-listing, rate limits, listing writes, conversation creation, reporting, admin moderation, immutable audit logs, and scheduled housekeeping.
- **`supabase/`**: Versioned PostgreSQL migrations (`0001_initial_schema.sql`, `0002_functions_and_triggers.sql`, `0003_rls_and_storage.sql`) with full-text + `pg_trgm` search, RLS policies, Realtime publication, and storage buckets.

## Quick Start

### 1. Database Setup (Supabase)
Apply the migrations in `supabase/migrations/` in numeric order via the Supabase CLI or SQL Editor:
1. `supabase/migrations/0001_initial_schema.sql`
2. `supabase/migrations/0002_functions_and_triggers.sql`
3. `supabase/migrations/0003_rls_and_storage.sql`
4. Optional: `supabase/seed.sql`

Copy `.env.example` to `.env` (for backend) and `frontend/.env` (for Vite) and populate your Supabase keys and `ALLOWED_EMAIL_DOMAINS`.

### 2. Backend (FastAPI)
```bash
python3 -m venv api/.venv
api/.venv/bin/pip install -r api/requirements.txt
api/.venv/bin/uvicorn api.index:app --reload --port 8000
```

Run backend tests:
```bash
api/.venv/bin/pytest api/tests -v
```

### 3. Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev
```

Run frontend typecheck, tests, and production build:
```bash
cd frontend
npm run typecheck
npm run test -- --run
npm run build
```
