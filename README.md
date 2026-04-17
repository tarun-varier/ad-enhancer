# AdEnhancer

Turn your ad's promise into your page's reality. Paste an ad creative and a landing page URL, and an AI pipeline rewrites the headline, CTA, and hero copy to match exactly what your ad promised — then grades the result against six CRO dimensions.

## Stack

- Next.js 14 (App Router) on Vercel
- OpenRouter (default model: `openai/gpt-4o-mini`) via the OpenAI-compatible SDK — sequential multi-agent pipeline
- cheerio for HTML parsing (no Playwright; serverless-friendly)
- Zod for schema validation
- Tailwind CSS with custom CSS variables
- Server-Sent Events for real-time pipeline progress

## Quick Start

```bash
# 1. Install
npm install

# 2. Set env var
cp .env.example .env.local
# Edit .env.local: add your OPENROUTER_API_KEY (get one at openrouter.ai/keys)

# 3. Run locally
npm run dev
# → http://localhost:3000
```

## Deploy to Vercel

```bash
vercel --prod
# Add OPENROUTER_API_KEY in Vercel dashboard → Settings → Environment Variables
# Optional: set OPENROUTER_MODEL to any OpenRouter model id (e.g. openai/gpt-4o, anthropic/claude-3.5-sonnet)
```

`vercel.json` sets `maxDuration: 60` on the pipeline route.

For accurate in-iframe asset proxying in production, set one of these:

- `NEXT_PUBLIC_PROXY_BASE_URL=https://your-deployment-url.vercel.app` (preferred)
- or `NEXT_PUBLIC_SITE_URL=https://your-deployment-url.vercel.app`

## Pipeline

```
Ad Analyzer → Page Extractor → CRO Personalizer → Edit Executor → UI Verifier
```

All agents live in `lib/agents/`. Schemas in `lib/schemas.ts`, prompts in `lib/prompts.ts`.

## Known Limitations

- JS-heavy SPAs may not parse fully (server-side HTML fetch only).
- Bot-protected pages may block the fetcher.
- Preview is demo-only — apply changes to your CMS manually.
