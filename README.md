# Skupost

Paste a product link. Get a week of social posts.

Skupost is a small SaaS for e-commerce sellers. You give it a product URL, it
extracts the listing (title, description, price, brand, image reference) and
generates a week of text-only social content in a chosen tone: reel scripts,
a carousel, stories, captions with hashtags, and ad copy. Generations are kept
in a history and can be shared through a public page.

## Stack

- Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4
- Supabase (Postgres + Auth + Row Level Security)
- Polar for subscriptions, checkout and webhooks
- Upstash Redis for rate limiting
- Sentry for error reporting
- AI text generation through a proxy endpoint (Grok / Claude), with an
  optional official provider as fallback

No images or video are generated; the output is text only.

## Getting started

```bash
npm install
cp .env.example .env.local
# fill .env.local (see below)
npm run dev
```

Open <http://localhost:3000>.

The database schema lives in `supabase/migrations/`. Apply it to your Supabase
project (SQL editor or `supabase db push`) before signing in.

## Environment variables

All variables are listed with empty values in `.env.example`. The important
groups:

| Group | Variables | Notes |
|---|---|---|
| Supabase | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | The service role key is server-only |
| Site | `NEXT_PUBLIC_SITE_URL` | Canonical URL for links and metadata |
| Admin | `ADMIN_EMAIL`, `ADMIN_USER_ID` | Who can open `/admin` |
| AI | `GROK_BASE_URL`, `CLAUDE_PROXY_BASE_URL`, `PROXY_API_KEY` | Proxy used for generation |
| AI fallback | `FALLBACK_AI_PROVIDER`, `FALLBACK_AI_API_KEY`, `FALLBACK_AI_MODEL` | Official API used only when the proxy fails |
| Billing | `POLAR_ENV`, `POLAR_ACCESS_TOKEN`, `POLAR_WEBHOOK_SECRET`, `POLAR_PRODUCT_ID_*` | `POLAR_SANDBOX_*` for sandbox |
| Rate limit | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Anonymous demo limits |
| Error reporting | `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN` | Optional |
| Channel scanning | `META_APP_ID`, `META_APP_SECRET`, `IG_ACCESS_TOKEN`, `IG_BUSINESS_ACCOUNT_ID`, `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET`, `REDDIT_USER_AGENT` | Used by the channel board under `/admin` |

## Architecture

```
app/
  page.tsx              landing page with the anonymous demo
  generate/             product link -> posts
  history/              past generations, public toggle
  p/[id]/               public share page for a generation
  pricing/, billing/    Polar checkout and subscription management
  admin/channels/       channel discovery board (Instagram, Reddit, Bluesky)
  api/                  route handlers: generate, extract, checkout, events,
                        attribution, claim, auth, admin, Polar webhook
lib/
  ai/                   provider calls, prompts, schema, rate limit, tones
  extract/              product page extraction
  generate/             generation pipeline and card shaping
  channels/             per-channel scanning and scoring
  polar/                billing client
  supabase/             browser, server and middleware clients
supabase/migrations/    schema, RLS policies and seeds
scripts/                fixture tests for extraction and channel scoring
```

The anonymous demo is limited per IP through Upstash. Signed-in users get plan
limits enforced by the billing state stored in Supabase.

## Tests

Fixture scripts, no test framework:

```bash
npm run test:extract    # product extraction fixtures
npm run test:channels   # channel scoring + hashtag packing fixtures
```

## Scripts

- `npm run dev` / `npm run build` / `npm run start` / `npm run lint`
