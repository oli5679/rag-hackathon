# London Flat Finder

A chat-based interface for finding rooms to rent in London. Uses OpenAI for conversational AI, Supabase Edge Functions for backend logic, and pgvector for semantic search.

## Architecture

- **Frontend**: React + TypeScript + Material UI
- **Backend**: Supabase Edge Functions (Deno)
- **Auth**: Supabase Auth (magic links)
- **Database**: Supabase PostgreSQL with RLS + pgvector
- **AI**: OpenAI (chat, embeddings, vision-based scoring)


## Prerequisites

- Node.js 18+
- [Supabase CLI](https://supabase.com/docs/guides/cli)
- Docker (for local Supabase)
- OpenAI API key

## Quick Start

### 1. Start Supabase (Local Development)

```bash
supabase start

# Outputs local credentials:
# - API URL: http://127.0.0.1:54321
# - anon key: eyJ...
# - Inbucket (email testing): http://127.0.0.1:54324
```

### 2. Set Up Edge Functions

```bash
supabase secrets set OPENAI_API_KEY=sk-...
supabase functions serve
```

### 3. Frontend Setup

```bash
cd frontend

cat > .env.local << 'EOF'
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_ANON_KEY=<your-anon-key>
VITE_APP_URL=http://localhost:5173
EOF

npm install
npm run dev
```

### 4. Magic Link Emails

For local development, emails are captured by Inbucket at http://127.0.0.1:54324

## Database Schema

Simplified schema with 4 core tables (defined in `supabase/schema.sql`):

| Table | Purpose |
|-------|---------|
| `profiles` | User profiles (auto-created on signup via trigger) |
| `user_listings` | User's property ratings - likes/dislikes with optional cached listing data |
| `user_journey_state` | Onboarding progress tracking |
| `email_alerts` | Email notification configuration |

The `listings` table (created via migration) stores property data with pgvector embeddings for semantic search.

### Design Principles

- **No conversation storage**: Chat messages are ephemeral (kept in React state only). This reduces complexity and storage costs.
- **Unified feedback**: Single `user_listings` table replaces separate shortlist/blacklist and like/dislike tables.
- **RLS everywhere**: All tables have Row Level Security - users can only access their own data.

## Database Commands

```bash
npm run db:start     # Start local Supabase
npm run db:stop      # Stop local Supabase
npm run db:status    # Show status and credentials
npm run db:reset     # Reset and apply migrations
npm run db:diff -- <name>  # Generate migration from schema changes
npm run db:types     # Regenerate TypeScript types
npm run db:push      # Push migrations to remote
```

## Project Structure

```
├── frontend/
│   ├── src/
│   │   ├── api/
│   │   │   ├── functions.ts      # Edge Function calls (chat, match-stream)
│   │   │   ├── browse.ts         # Browse mode streaming
│   │   │   └── journey.ts        # User journey state API
│   │   ├── components/
│   │   │   ├── ChatPanel.tsx     # Chat interface
│   │   │   ├── ResultsModal.tsx  # Search results
│   │   │   ├── BrowseMode.tsx    # Infinite scroll browser
│   │   │   ├── AlertsModal.tsx   # Email alerts config
│   │   │   └── LoginModal.tsx    # Auth UI
│   │   ├── hooks/
│   │   │   ├── useChatController.ts   # Chat orchestration (stateless)
│   │   │   ├── useUserListings.ts     # Unified listing feedback
│   │   │   ├── useBrowse.ts           # Browse mode state
│   │   │   ├── useEmailAlerts.ts      # Alert configuration
│   │   │   └── useJourneyState.ts     # Onboarding tracking
│   │   ├── types/
│   │   │   ├── index.ts          # App types
│   │   │   └── supabase.ts       # Generated DB types
│   │   └── utils/
│   │       ├── sse.ts            # SSE stream parsing
│   │       └── rent.ts           # Rent normalization
│   └── package.json
├── supabase/
│   ├── functions/
│   │   ├── chat/                 # Chat endpoint
│   │   ├── match-stream/         # SSE streaming matches
│   │   └── send-email-alerts/    # Scheduled notifications
│   ├── schema.sql                # Source of truth
│   └── migrations/
└── scraping/                     # Data ingestion scripts
```

## Edge Functions

| Function | Description |
|----------|-------------|
| `chat` | Process messages, extract preferences, update journey state |
| `match-stream` | SSE streaming of scored property matches |
| `send-email-alerts` | Scheduled email notifications |

## Usage

1. Start Supabase and frontend
2. Open http://localhost:5173
3. Enter email for magic link (check Inbucket at http://127.0.0.1:54324)
4. Chat about your preferences:
   - "Looking for a room under £700"
   - "I work at Bank, max 30 min commute"
   - "Need a pet-friendly place"
5. Browse and rate properties
6. Set up email alerts for new matches

## Production Deployment

### Frontend (Vercel)

Environment variables:

| Variable | Description |
|----------|-------------|
| `VITE_SUPABASE_URL` | Production Supabase URL |
| `VITE_SUPABASE_ANON_KEY` | Production Anon Key |
| `VITE_APP_URL` | Vercel production URL |

```bash
cd frontend && vercel --prod
```

### Edge Functions

```bash
supabase functions deploy chat
supabase functions deploy match-stream
supabase functions deploy send-email-alerts
```

### Auth Configuration

Add your Vercel URL to Supabase Dashboard > Authentication > URL Configuration > Redirect URLs.

### Email Alerts Cron Job

Email alerts run hourly via pg_cron. After deploying, set up the job in SQL Editor:

```sql
SELECT cron.schedule(
  'send-email-alerts-hourly',
  '0 * * * *',
  $$
  SELECT net.http_post(
    url := 'https://YOUR_PROJECT_REF.supabase.co/functions/v1/send-email-alerts',
    headers := '{"Authorization": "Bearer YOUR_SERVICE_ROLE_KEY", "Content-Type": "application/json"}'::jsonb,
    body := '{}'::jsonb
  );
  $$
);
```

Monitor job runs:
```sql
SELECT * FROM cron.job_run_details ORDER BY start_time DESC LIMIT 10;
```
