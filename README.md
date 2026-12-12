# UniTrade — Heritage Campus Marketplace

A private, college-exclusive peer-to-peer marketplace for Heritage Institute of Technology (`@heritageit.edu.in`) students, built with React, Vite, TypeScript, Tailwind CSS, FastAPI, PostgreSQL, WebSockets, and Brevo OTP email delivery.

## Architecture

- **`frontend/`**: React + Vite + TypeScript + Tailwind CSS + TanStack Query + React Router.
  - Public browsing on `/`, `/browse`, `/search`, `/category/:slug`, and `/listings/:id`; buying, messaging, saving, reporting, and selling require `@heritageit.edu.in` OTP login.
- **`api/`**: FastAPI backend handling Brevo OTP generation/verification, JWT access & refresh tokens, PostgreSQL search & CRUD, image uploads (`STORAGE_BACKEND=local` via `/api/media` for local testing, `STORAGE_BACKEND=r2` for Cloudflare R2 in production), WebSocket real-time chat (`/api/ws/inbox`), moderation, and housekeeping.
- **`db/`**: Pure PostgreSQL migrations (`0001_initial_schema.sql`, `0002_functions_and_triggers.sql`) with full-text + `pg_trgm` search, triggers, and atomic rate limiting.

## Local Development (`psql` + FastAPI + Vite)

### 1. Database Setup (`psql`)
Create the PostgreSQL user & database and apply migrations:
```bash
psql -U postgres -c "CREATE USER unitrade WITH PASSWORD 'unitrade_dev_pass';"
psql -U postgres -c "CREATE DATABASE unitrade OWNER unitrade;"
psql "postgresql://unitrade:unitrade_dev_pass@localhost:5432/unitrade" -f db/migrations/0001_initial_schema.sql
psql "postgresql://unitrade:unitrade_dev_pass@localhost:5432/unitrade" -f db/migrations/0002_functions_and_triggers.sql
```

Copy `.env.example` to `.env` and configure `DATABASE_URL`, `JWT_SECRET`, `BREVO_API_KEY` (leave `BREVO_API_KEY` empty with `ALLOW_DEV_OTP_LOG=true` in local dev to read OTPs from server logs), `STORAGE_BACKEND=local` (for local disk uploads under `UPLOAD_DIR`), and `ALLOWED_EMAIL_DOMAINS=heritageit.edu.in`.

In production, set `STORAGE_BACKEND=r2` along with `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, and `R2_PUBLIC_BASE_URL` to store and serve listing images via Cloudflare R2.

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

## Docker Deployment (PostgreSQL + FastAPI + Nginx)

```bash
cp .env.example .env
# Edit .env with strong JWT_SECRET, POSTGRES_PASSWORD, and live BREVO_API_KEY
docker compose up --build -d
```

To promote a registered student to campus moderator/admin:
```bash
docker compose exec db psql -U unitrade -d unitrade -c "UPDATE public.users SET is_admin = true WHERE email = 'moderator@heritageit.edu.in';"
```
