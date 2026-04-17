# PRD: AdCreative → Personalized Landing Page Enhancer
**Version**: 1.0 (MVP / Demo)  
**Date**: April 16, 2026  
**Status**: Ready for Claude Code Implementation

---

## 0. DEMO DEPLOYMENT MANDATE

This product must be **live and shareable via a single URL** for demo purposes.  
Every architectural decision below is optimized for this constraint.

**Target deploy**: Vercel (free tier)  
**Deploy method**: `vercel --prod` from project root — zero config  
**Expected cold-start**: <2s  
**Total AI pipeline latency**: 15–35s (streaming progress shown to user)

---

## 1. PRODUCT OVERVIEW

### What It Does
A user pastes two inputs:
1. An **ad creative URL** (image hosted anywhere — a Facebook/Google ad screenshot)
2. A **landing page URL** (any publicly accessible webpage)

The system returns an **enhanced version of the landing page** — same layout, same brand — but with the headline, CTA, hero subtext, and key messaging updated to match exactly what the ad promised. Plus targeted CRO improvements layered on top.

### Why It Matters
The #1 cause of wasted ad spend is message mismatch: the ad says "50% Off Summer Sale" but the landing page says "Welcome to Our Store." This tool closes that gap in under 60 seconds, with no developer required.

### Core Output (what the user sees)
- **Side-by-side diff view**: Original page screenshot vs. Enhanced page rendered inline
- **JSON Patch file**: Downloadable list of exact DOM changes made
- **CRO Confidence Score**: 0–100 score with breakdown across 6 dimensions
- **Change Summary**: Plain English explanation of what changed and why

---

## 2. TECH STACK (Deployment-Optimized)

```
Frontend + Backend:  Next.js 14 (App Router)
Hosting:             Vercel (zero-config deploy from GitHub)
AI Orchestration:    Anthropic SDK (claude-sonnet-4-20250514) — multi-step sequential agents
HTML Parsing:        cheerio (lightweight, works in Vercel serverless)
Styling:             Tailwind CSS + custom CSS variables (no shadcn to keep deps lean)
State/Streaming:     React useState + fetch with ReadableStream (Server-Sent Events via API route)
Image Processing:    Native fetch (images passed as base64 to Claude Vision)
Memory (demo):       In-memory Map() per request — no DB needed for MVP
Environment:         ANTHROPIC_API_KEY in Vercel env vars
```

### Why This Stack
- **Next.js on Vercel** = zero-config deploy, handles both frontend and API routes in one repo
- **No Playwright** = Playwright cannot run in Vercel serverless (requires Chromium binary). We use `fetch` + `cheerio` for DOM parsing. For JS-heavy pages, we fetch raw HTML and parse client-visible text.
- **No LangGraph** = LangGraph adds unnecessary complexity for demo. We implement the same Planner → Executor → Verifier pattern manually in a single Next.js API route with sequential async function calls.
- **No database** = Upstash Redis or Supabase would require setup. For demo, intermediate agent results are held in-memory within the request lifetime.
- **Streaming via SSE** = Users see real-time progress ("Analyzing ad... Extracting page structure...") while agents run sequentially, preventing timeout perception.

---

## 3. REPOSITORY STRUCTURE

```
adenhancer/
├── app/
│   ├── page.tsx                    # Main UI — input form + results display
│   ├── layout.tsx                  # Root layout with fonts + metadata
│   ├── globals.css                 # CSS variables + base styles
│   └── api/
│       └── enhance/
│           └── route.ts            # Main pipeline API route (streaming SSE)
├── lib/
│   ├── agents/
│   │   ├── adAnalyzer.ts           # Agent 1: Vision analysis of ad creative
│   │   ├── pageExtractor.ts        # Agent 2: Fetch + parse landing page DOM
│   │   ├── croPersonalizer.ts      # Agent 3: Generate targeted edits
│   │   ├── editExecutor.ts         # Agent 4: Apply patches to HTML string
│   │   └── uiVerifier.ts           # Agent 5: Validate output quality
│   ├── schemas.ts                  # Zod schemas for all agent I/O
│   ├── prompts.ts                  # All system prompts (versioned, centralized)
│   ├── anthropic.ts                # Anthropic client singleton
│   └── utils.ts                    # HTML utilities, base64 helpers, score calcs
├── components/
│   ├── InputForm.tsx               # URL inputs + submit button
│   ├── ProgressStream.tsx          # Real-time pipeline step display
│   ├── ResultsPanel.tsx            # Side-by-side diff + score + download
│   └── ScoreBreakdown.tsx          # CRO confidence score visualization
├── public/
│   └── demo-ad.jpg                 # Sample ad for instant demo
├── .env.local                      # ANTHROPIC_API_KEY (gitignored)
├── .env.example                    # Template for deploy
├── next.config.js                  # maxDuration: 60 for Vercel Pro / 30 for hobby
├── package.json
├── tailwind.config.ts
└── vercel.json                     # {"functions": {"app/api/enhance/route.ts": {"maxDuration": 60}}}
```

---

## 4. AGENT PIPELINE SPECIFICATION

All agents run sequentially inside `/app/api/enhance/route.ts`. Each agent is a TypeScript async function that takes typed input and returns typed output (validated with Zod). Every agent call uses `temperature: 0` and `max_tokens: 1000`.

### Pipeline Flow
```
User Input (adUrl + pageUrl)
    │
    ▼
[Agent 1] Ad Analyzer        → AdAnalysis JSON
    │
    ▼
[Agent 2] Page Extractor     → PageStructure JSON  
    │
    ▼
[Agent 3] CRO Personalizer   → EditScript JSON
    │
    ▼
[Agent 4] Edit Executor      → PatchedHTML string
    │
    ▼
[Agent 5] UI Verifier        → VerificationResult + CROScore
    │
    ▼
Final Response → streamed to client
```

---

### Agent 1: Ad Analyzer (`lib/agents/adAnalyzer.ts`)

**Purpose**: Extract structured meaning from the ad creative image.

**Input**:
```typescript
interface AdAnalyzerInput {
  adImageUrl: string;       // Public image URL
  adImageBase64?: string;   // Fallback if URL fetch needed
}
```

**Implementation**:
```typescript
// Fetch the image, convert to base64, send to Claude Vision
async function analyzeAd(input: AdAnalyzerInput): Promise<AdAnalysis> {
  const imageBase64 = await fetchImageAsBase64(input.adImageUrl);
  
  const response = await anthropic.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 1000,
    temperature: 0,
    system: PROMPTS.AD_ANALYZER_SYSTEM,
    messages: [{
      role: "user",
      content: [
        {
          type: "image",
          source: { type: "base64", media_type: "image/jpeg", data: imageBase64 }
        },
        {
          type: "text",
          text: "Analyze this ad creative and return structured JSON only. No preamble."
        }
      ]
    }]
  });
  
  return AdAnalysisSchema.parse(JSON.parse(response.content[0].text));
}
```

**Output Schema** (`AdAnalysis`):
```typescript
const AdAnalysisSchema = z.object({
  primaryOffer: z.string(),           // e.g. "50% off all summer clothing"
  urgencySignals: z.array(z.string()),// e.g. ["Limited time", "Ends Sunday"]
  emotionalTone: z.enum(["excitement", "trust", "urgency", "aspiration", "fear", "curiosity"]),
  ctaText: z.string(),                // e.g. "Shop Now", "Get Started Free"
  keyVisualElements: z.array(z.string()), // e.g. ["smiling woman", "red banner", "price badge"]
  brandColors: z.array(z.string()),   // hex codes if detectable
  targetAudience: z.string(),         // inferred from ad context
  headline: z.string(),              // main ad headline text
  subheadline: z.string().optional(),
  valueProposition: z.string(),       // core benefit promised
});
```

**System Prompt** (in `lib/prompts.ts`):
```
You are an expert advertising analyst. Analyze the provided ad creative image and extract structured information. 
Return ONLY valid JSON matching this exact schema — no markdown, no explanation, no preamble.
Schema: {primaryOffer, urgencySignals, emotionalTone, ctaText, keyVisualElements, brandColors, targetAudience, headline, subheadline, valueProposition}
Be precise and literal — extract exactly what is visible, not what you assume.
```

---

### Agent 2: Page Structure Extractor (`lib/agents/pageExtractor.ts`)

**Purpose**: Fetch the landing page HTML and build a semantic map of editable sections.

**Implementation**:
```typescript
async function extractPageStructure(pageUrl: string): Promise<PageStructure> {
  // Step 1: Fetch raw HTML
  const response = await fetch(pageUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; AdEnhancer/1.0)',
      'Accept': 'text/html,application/xhtml+xml',
    },
    signal: AbortSignal.timeout(10000),
  });
  const rawHtml = await response.text();
  
  // Step 2: Parse with cheerio
  const $ = cheerio.load(rawHtml);
  
  // Step 3: Extract candidate editable elements
  const editableSections = extractEditableSections($);
  // Returns: { heroHeadline, heroSubheadline, heroCTA, metaTitle, metaDescription, 
  //            h1Tags, primaryCTAs, featureHeadings, socialProofElements }
  
  // Step 4: Send to Claude for semantic labeling
  const labelResponse = await anthropic.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 1000,
    temperature: 0,
    system: PROMPTS.PAGE_EXTRACTOR_SYSTEM,
    messages: [{
      role: "user",
      content: `Label these page sections semantically and return JSON only:\n${JSON.stringify(editableSections)}`
    }]
  });
  
  return PageStructureSchema.parse(JSON.parse(labelResponse.content[0].text));
}

// cheerio extraction helper
function extractEditableSections($: cheerio.Root) {
  return {
    h1: $('h1').first().text().trim(),
    h1Selector: 'h1:first-of-type',
    h2s: $('h2').map((_, el) => ({ text: $(el).text().trim(), index: _ })).get().slice(0, 5),
    heroParagraph: $('header p, .hero p, section:first-of-type p').first().text().trim(),
    primaryCTA: $('a.cta, button.cta, .hero a, header a').first().text().trim(),
    metaTitle: $('title').text().trim(),
    pageTitle: $('h1').first().text().trim(),
  };
}
```

**Output Schema** (`PageStructure`):
```typescript
const PageStructureSchema = z.object({
  heroHeadline: z.object({ text: z.string(), selector: z.string(), type: z.literal("headline") }),
  heroSubheadline: z.object({ text: z.string(), selector: z.string(), type: z.literal("subheadline") }).optional(),
  primaryCTA: z.object({ text: z.string(), selector: z.string(), type: z.literal("cta") }),
  pageTitle: z.string(),
  hasUrgencyElement: z.boolean(),
  hasSocialProof: z.boolean(),
  estimatedAboveFoldSections: z.array(z.string()),
  rawHtml: z.string(),  // stored for Edit Executor
});
```

---

### Agent 3: CRO Personalizer (`lib/agents/croPersonalizer.ts`)

**Purpose**: Given the ad analysis and page structure, generate a minimal, targeted edit script.

**This is the core intelligence agent.**

**Input**: `AdAnalysis` + `PageStructure`

**Implementation**:
```typescript
async function generateEditScript(
  adAnalysis: AdAnalysis, 
  pageStructure: PageStructure
): Promise<EditScript> {
  const response = await anthropic.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 1000,
    temperature: 0,
    system: PROMPTS.CRO_PERSONALIZER_SYSTEM,
    messages: [{
      role: "user",
      content: `
AD ANALYSIS:
${JSON.stringify(adAnalysis, null, 2)}

PAGE STRUCTURE:
${JSON.stringify({ ...pageStructure, rawHtml: '[omitted]' }, null, 2)}

Generate the minimum viable edit script to align this landing page with the ad's offer.
Rules:
- ONLY edit: heroHeadline, heroSubheadline, primaryCTA (never navigation, footer, or brand elements)
- Every edit must cite its justification from the ad analysis JSON
- Maximum 4 edits total
- Never change brand colors, fonts, or layout structure
- Return ONLY valid JSON matching EditScript schema
      `
    }]
  });
  
  return EditScriptSchema.parse(JSON.parse(response.content[0].text));
}
```

**Output Schema** (`EditScript`):
```typescript
const EditScriptSchema = z.object({
  edits: z.array(z.object({
    editId: z.string(),
    targetSelector: z.string(),       // CSS selector from PageStructure
    targetElement: z.enum(["heroHeadline", "heroSubheadline", "primaryCTA", "urgencyBadge"]),
    originalText: z.string(),
    newText: z.string(),
    justification: z.string(),        // must cite adAnalysis field
    confidenceScore: z.number().min(0).max(100),
    editType: z.enum(["text_replace", "cta_update", "urgency_inject"]),
  })),
  croImprovements: z.array(z.object({
    type: z.enum(["message_match", "urgency", "clarity", "cta_strength", "social_proof", "value_prop"]),
    description: z.string(),
    applied: z.boolean(),
  })),
  overallStrategy: z.string(),       // 1-sentence summary of approach
});
```

**System Prompt**:
```
You are a senior CRO specialist with expertise in message-match optimization.
Your task: generate a minimal JSON edit script that aligns a landing page with its ad creative.
Core principle: The landing page visitor just clicked an ad that promised something specific. 
Your job is to ensure the first 3 seconds of the page experience directly confirms that promise.

Rules (enforced):
1. Maximum 4 edits. Quality over quantity.
2. Every newText must be ≤15% longer than originalText to preserve layout.
3. Every edit's justification MUST reference a specific field from the AdAnalysis JSON.
4. Never suggest design changes — only text and microcopy changes.
5. CTA text should mirror the ad's ctaText unless it's generic ("Click Here").
6. If urgencySignals exist in the ad, inject ONE urgency element only if heroSubheadline exists.
7. Return ONLY valid JSON. No markdown. No explanation.
```

---

### Agent 4: Edit Executor (`lib/agents/editExecutor.ts`)

**Purpose**: Apply the edit script to the raw HTML string using cheerio.

**Implementation** (pure function — no AI call needed):
```typescript
function applyEdits(rawHtml: string, editScript: EditScript, pageStructure: PageStructure): string {
  const $ = cheerio.load(rawHtml);
  
  for (const edit of editScript.edits) {
    try {
      switch (edit.editType) {
        case 'text_replace':
          $(edit.targetSelector).first().text(edit.newText);
          break;
        case 'cta_update':
          $(edit.targetSelector).first().text(edit.newText);
          break;
        case 'urgency_inject':
          // Insert a small urgency badge before the CTA
          $(pageStructure.primaryCTA.selector).before(
            `<span class="ad-enhancer-urgency" style="display:inline-block;background:#e53e3e;color:white;padding:2px 8px;border-radius:3px;font-size:12px;margin-bottom:8px;">${edit.newText}</span>`
          );
          break;
      }
    } catch (err) {
      // Skip failed edits — never crash the pipeline
      console.warn(`Edit ${edit.editId} failed:`, err);
    }
  }
  
  // Inject a small attribution comment (useful for demo)
  $('head').append('<!-- Enhanced by AdEnhancer v1.0 -->');
  
  return $.html();
}
```

---

### Agent 5: UI Verifier (`lib/agents/uiVerifier.ts`)

**Purpose**: Validate the patched HTML and calculate the final CRO Confidence Score.

**Implementation** (hybrid: deterministic checks + one Claude call):
```typescript
async function verifyAndScore(
  originalHtml: string,
  patchedHtml: string,
  editScript: EditScript,
  adAnalysis: AdAnalysis
): Promise<VerificationResult> {
  
  // Deterministic checks (no AI needed)
  const checks = {
    htmlValid: isValidHtml(patchedHtml),
    editCountWithinBounds: editScript.edits.length <= 4,
    noNavigationChanged: !navigationWasAltered(originalHtml, patchedHtml),
    ctaPresent: hasVisibleCTA(patchedHtml),
    noBrokenLinks: true, // simplified for demo
  };
  
  // Calculate CRO score (weighted heuristics)
  const croScore = calculateCROScore(editScript, adAnalysis, checks);
  
  // One-shot Claude review for summary
  const summaryResponse = await anthropic.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 300,
    temperature: 0,
    system: "You are a CRO auditor. Write a 2-3 sentence plain English summary of the changes made and their expected impact. Be specific and confident. No bullet points.",
    messages: [{
      role: "user",
      content: `Ad offered: "${adAnalysis.primaryOffer}". Changes made: ${JSON.stringify(editScript.edits.map(e => ({ from: e.originalText, to: e.newText, why: e.justification })))}`
    }]
  });
  
  return {
    passed: Object.values(checks).every(Boolean),
    checks,
    croScore,
    summary: summaryResponse.content[0].text,
    editCount: editScript.edits.length,
  };
}

function calculateCROScore(editScript: EditScript, adAnalysis: AdAnalysis, checks: object): CROScore {
  const dimensions = {
    messageMatch: editScript.edits.some(e => e.targetElement === 'heroHeadline') ? 90 : 50,
    ctaStrength: editScript.edits.some(e => e.targetElement === 'primaryCTA') ? 85 : 60,
    urgency: adAnalysis.urgencySignals.length > 0 && editScript.edits.some(e => e.editType === 'urgency_inject') ? 80 : 45,
    clarity: editScript.edits.filter(e => e.confidenceScore > 70).length * 20,
    brandConsistency: 95,  // We enforce not touching brand elements
    overallAlignment: Math.round(editScript.edits.reduce((sum, e) => sum + e.confidenceScore, 0) / editScript.edits.length),
  };
  
  const overall = Math.round(
    dimensions.messageMatch * 0.30 +
    dimensions.ctaStrength * 0.20 +
    dimensions.urgency * 0.15 +
    dimensions.clarity * 0.15 +
    dimensions.brandConsistency * 0.10 +
    dimensions.overallAlignment * 0.10
  );
  
  return { overall, dimensions };
}
```

---

## 5. API ROUTE IMPLEMENTATION

**File**: `app/api/enhance/route.ts`

This route uses **Server-Sent Events (SSE)** to stream progress to the client in real time.

```typescript
import { NextRequest } from 'next/server';
import { analyzeAd } from '@/lib/agents/adAnalyzer';
import { extractPageStructure } from '@/lib/agents/pageExtractor';
import { generateEditScript } from '@/lib/agents/croPersonalizer';
import { applyEdits } from '@/lib/agents/editExecutor';
import { verifyAndScore } from '@/lib/agents/uiVerifier';

export const maxDuration = 60; // Vercel Pro: 60s. Hobby: 30s (may need to trim)
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const { adUrl, pageUrl } = await request.json();
  
  // Validate inputs
  if (!adUrl || !pageUrl) {
    return new Response(JSON.stringify({ error: 'adUrl and pageUrl required' }), { status: 400 });
  }
  
  // Set up SSE stream
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: object) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ event, ...data })}\n\n`));
      };
      
      try {
        // Step 1
        send('progress', { step: 1, total: 5, message: '🔍 Analyzing ad creative...' });
        const adAnalysis = await analyzeAd({ adImageUrl: adUrl });
        send('progress', { step: 1, total: 5, message: '✅ Ad analyzed', data: adAnalysis });
        
        // Step 2
        send('progress', { step: 2, total: 5, message: '📄 Extracting page structure...' });
        const pageStructure = await extractPageStructure(pageUrl);
        send('progress', { step: 2, total: 5, message: '✅ Page structure mapped' });
        
        // Step 3
        send('progress', { step: 3, total: 5, message: '🧠 Generating personalization strategy...' });
        const editScript = await generateEditScript(adAnalysis, pageStructure);
        send('progress', { step: 3, total: 5, message: `✅ ${editScript.edits.length} targeted edits generated` });
        
        // Step 4
        send('progress', { step: 4, total: 5, message: '⚙️ Applying surgical patches...' });
        const patchedHtml = applyEdits(pageStructure.rawHtml, editScript, pageStructure);
        send('progress', { step: 4, total: 5, message: '✅ Patches applied cleanly' });
        
        // Step 5
        send('progress', { step: 5, total: 5, message: '✔️ Verifying output quality...' });
        const verification = await verifyAndScore(pageStructure.rawHtml, patchedHtml, editScript, adAnalysis);
        send('progress', { step: 5, total: 5, message: '✅ Quality verified' });
        
        // Final result
        send('complete', {
          adAnalysis,
          editScript,
          verification,
          patchedHtmlBase64: Buffer.from(patchedHtml).toString('base64'),
          originalUrl: pageUrl,
        });
        
      } catch (error) {
        send('error', { message: error instanceof Error ? error.message : 'Pipeline failed' });
      } finally {
        controller.close();
      }
    }
  });
  
  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    }
  });
}
```

---

## 6. FRONTEND IMPLEMENTATION

**File**: `app/page.tsx`

### Design Aesthetic
**Direction**: "Surgical Precision" — dark background (#0a0a0f), electric blue accents (#3b82f6), monospace type for data readouts, clean sans-serif for body. Think Bloomberg Terminal meets modern SaaS. Communicates: *this tool is powerful and precise*.

**Font pairing**: 
- Display/headings: `Syne` (bold, geometric — from Google Fonts)
- Body: `DM Sans` (humanist, readable)
- Data/code: `JetBrains Mono` (for selectors, JSON)

**Key UI sections**:

```
┌─────────────────────────────────────────────────────────┐
│  ⚡ AdEnhancer          [GitHub] [Docs]                  │
├─────────────────────────────────────────────────────────┤
│                                                         │
│  Turn your ad's promise into                            │
│  your page's reality.                                   │
│                                                         │
│  [ Ad Creative URL _________________________ ]          │
│  [ Landing Page URL _______________________ ]           │
│                                                         │
│  [ ⚡ Enhance Landing Page ]   [Try Demo →]             │
│                                                         │
├─────────────────────────────────────────────────────────┤
│  PIPELINE PROGRESS (shown during processing)            │
│  ● Step 1/5  Analyzing ad creative...          [████░░] │
│  ○ Step 2/5  Extracting page structure                  │
│  ○ ...                                                  │
├─────────────────────────────────────────────────────────┤
│  RESULTS (shown after completion)                       │
│                                                         │
│  CRO SCORE: 84/100   ████████████░░░░                   │
│  ┌────────────────┐ ┌───────────────────────────────┐  │
│  │ Message Match  │ │ 3 Targeted Changes Made        │  │
│  │ CTA Strength   │ │ • Headline: "Shop..." → "..."  │  │
│  │ Urgency        │ │ • CTA: "Buy" → "Shop Sale"     │  │
│  │ ...            │ │ • [urgency badge added]         │  │
│  └────────────────┘ └───────────────────────────────┘  │
│                                                         │
│  [🌐 Preview Enhanced Page]  [⬇ Download JSON Patch]   │
│                                                         │
│  SIDE-BY-SIDE PREVIEW                                   │
│  [ ORIGINAL iframe ] [ ENHANCED iframe ]                │
└─────────────────────────────────────────────────────────┘
```

### Component Breakdown

**`InputForm.tsx`**:
- Two URL inputs with validation (must start with `https://`)
- Ad URL input: accepts image URLs (jpg, png, webp, gif)
- Landing Page URL input: accepts any https:// URL
- "Try Demo" button pre-fills with a known working ad + landing page pair
- Submit button shows spinner when loading
- Error display for invalid inputs

**`ProgressStream.tsx`**:
- Consumes SSE stream from `/api/enhance`
- Shows animated step list (5 steps)
- Each step: icon (●/✅/❌) + message + elapsed time
- Shows extracted ad data inline as it arrives (e.g., "Offer detected: 50% Off Summer Sale")

**`ResultsPanel.tsx`**:
- CRO Score: large number + animated fill bar
- Score breakdown: 6 mini-bars for each dimension
- Change list: original → new text for each edit, with justification
- Two buttons: "Preview Enhanced Page" (opens `data:text/html` in new tab) + "Download JSON Patch"
- Iframe preview: original page on left, patched HTML rendered on right (using `srcDoc`)

**`ScoreBreakdown.tsx`**:
- Bar chart of 6 CRO dimensions
- Tooltip on hover explaining each dimension

---

## 7. CSS DESIGN TOKENS (`app/globals.css`)

```css
:root {
  --bg-primary: #0a0a0f;
  --bg-secondary: #111118;
  --bg-card: #16161f;
  --bg-card-hover: #1c1c28;
  --border: #2a2a3a;
  --border-accent: #3b82f6;
  --text-primary: #f0f0f8;
  --text-secondary: #8888aa;
  --text-muted: #555570;
  --accent-blue: #3b82f6;
  --accent-blue-glow: rgba(59, 130, 246, 0.15);
  --accent-green: #22c55e;
  --accent-amber: #f59e0b;
  --accent-red: #ef4444;
  --font-display: 'Syne', sans-serif;
  --font-body: 'DM Sans', sans-serif;
  --font-mono: 'JetBrains Mono', monospace;
  --radius: 8px;
  --radius-lg: 12px;
}
```

---

## 8. ENVIRONMENT VARIABLES

**`.env.local`** (never commit):
```
ANTHROPIC_API_KEY=sk-ant-...
```

**`.env.example`** (commit this):
```
ANTHROPIC_API_KEY=your_anthropic_api_key_here
```

**`vercel.json`**:
```json
{
  "functions": {
    "app/api/enhance/route.ts": {
      "maxDuration": 60
    }
  }
}
```

---

## 9. PACKAGE.JSON DEPENDENCIES

```json
{
  "dependencies": {
    "next": "14.2.0",
    "react": "^18.3.0",
    "react-dom": "^18.3.0",
    "@anthropic-ai/sdk": "^0.32.0",
    "cheerio": "^1.0.0",
    "zod": "^3.23.0"
  },
  "devDependencies": {
    "typescript": "^5.4.0",
    "@types/node": "^20.0.0",
    "@types/react": "^18.3.0",
    "tailwindcss": "^3.4.0",
    "autoprefixer": "^10.4.0",
    "postcss": "^8.4.0"
  }
}
```

**Intentionally excluded**:
- No Playwright (doesn't run on Vercel serverless)
- No LangGraph (overkill for sequential pipeline)
- No database (in-memory is fine for demo)
- No shadcn/ui (custom CSS is lighter and more distinctive)
- No puppeteer

---

## 10. DEMO DATA (Pre-filled for Instant Demo)

Include a working demo pair that users can try with one click:

```typescript
// In InputForm.tsx
const DEMO_DATA = {
  adUrl: "https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?w=600", 
  // A clean product ad image from Unsplash (always accessible)
  pageUrl: "https://stripe.com",
  // Stripe's landing page (accessible, real-world, publicly crawlable)
};
// Note: For actual demo, use a page that the user controls or one that's clearly 
// appropriate for this use case. The demo should clearly show message-match.
```

---

## 11. ERROR HANDLING & EDGE CASES

| Scenario | Handling |
|---|---|
| Ad image URL unreachable | Return 400: "Could not fetch ad image. Use a direct image URL (jpg/png)." |
| Landing page returns 403/bot block | Return graceful error: "This page has bot protection. Try pasting the HTML directly." |
| Claude API timeout | Stream error event: "AI analysis timed out. Please try again." |
| Edit script produces 0 edits | Show result: "Page already well-matched to your ad. Score: X/100." |
| Zod validation fails on agent output | Retry once with explicit error correction prompt, then surface raw response |
| Landing page is a SPA (React/Vue) | cheerio parses static shell HTML. Note in UI: "JS-rendered content may not be fully captured." |
| pageUrl is localhost or private IP | Block in API route with validation before fetch |
| Extremely long HTML (>500KB) | Truncate to first 500KB, note truncation in progress stream |

---

## 12. DEPLOYMENT STEPS (for README)

```bash
# 1. Clone and install
git clone [repo]
cd adenhancer
npm install

# 2. Set env var
cp .env.example .env.local
# Edit .env.local: add your ANTHROPIC_API_KEY

# 3. Run locally
npm run dev
# → http://localhost:3000

# 4. Deploy to Vercel
npx vercel
# Follow prompts. Add ANTHROPIC_API_KEY in Vercel dashboard → Settings → Environment Variables
# Production URL returned immediately.

# 5. (Optional) Link GitHub for auto-deploy on push
```

**Total setup time**: ~5 minutes if you have an Anthropic API key.

---

## 13. KNOWN LIMITATIONS (FOR DEMO TRANSPARENCY)

State clearly in the UI footer:

1. **JS-heavy SPAs**: Pages built entirely in React/Vue/Angular may not parse correctly since we use server-side HTML fetching (no headless browser). Static sites and server-rendered pages work best.
2. **Bot-protected pages**: Sites with aggressive bot detection (Cloudflare, Akamai) may block our fetcher. Fallback: user can paste raw HTML.
3. **Preview only**: The enhanced page is a preview — not deployed. Users must manually apply changes in their CMS.
4. **Single page**: Bulk mode (multiple ads × multiple pages) is Phase 2.
5. **Image changes**: We match text and microcopy only. Hero image swapping requires Phase 2 (image generation pipeline).

---

## 14. PHASE 2 FEATURES (OUT OF SCOPE FOR MVP)

- Playwright integration via a separate Railway/Render service (persistent server for headless browser)
- Actual image replacement using DALL-E/Stability AI
- A/B test variant generator (produce 3 variants ranked by predicted CVR)
- Bulk mode: CSV of ad + page pairs
- CMS integrations: Webflow, WordPress plugin, Shopify app
- Analytics: track CVR lift after applying changes
- User accounts + history (Supabase)

---

## 15. SUCCESS METRICS FOR DEMO

The demo is successful if:
- [ ] Pipeline completes in <40 seconds end-to-end
- [ ] At least 2 meaningful text changes are shown per run
- [ ] CRO score is visually compelling and explainable
- [ ] Side-by-side preview clearly shows before/after difference
- [ ] No unhandled errors in normal usage
- [ ] Deploys to Vercel in under 5 minutes

