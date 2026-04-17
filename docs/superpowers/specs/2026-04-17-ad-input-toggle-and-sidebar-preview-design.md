# Ad Input Toggle and Sidebar Preview Design

## Goal

Add a clean toggle-based ad input flow (URL vs file upload), and show the ad creative preview in the sidebar while the pipeline is analyzing/running.

## Current Context

- Frontend state and request flow lives in `app/page.tsx`.
- Pipeline API lives in `app/api/enhance/route.ts` and streams SSE updates.
- Ad analysis supports both URL and data URL already (`lib/agents/adAnalyzer.ts` has `adImageDataUrl?`).
- Existing API validation currently requires `adUrl` and `pageUrl`.

## Scope

In scope:

1. Add UI toggle for ad source mode.
2. Add file upload path in frontend and payload support in API.
3. Show ad preview card in sidebar while running.
4. Keep existing pipeline + score behavior unchanged.

Out of scope:

1. Asset persistence/storage/CDN upload.
2. New backend upload endpoint.
3. Multi-file upload.

## UX Design

### Ad Source Toggle

- Add segmented control above ad input in form:
  - `Image URL`
  - `Upload image`
- Only one mode active at a time.
- URL mode retains existing `type="url"` field.
- Upload mode shows `type="file" accept="image/*"` field and selected file name.

### Validation Behavior

- URL mode:
  - Require non-empty URL starting with `http`.
- Upload mode:
  - Require one selected file.
  - Require MIME to start with `image/`.
  - Convert file to data URL before submit.
- `pageUrl` remains required in both modes.

### Sidebar Ad Preview

- Show in sidebar during `phase === "running"`.
- Preview source resolution order:
  1. Uploaded file object URL (if upload mode)
  2. URL input value (if URL mode)
- Card includes:
  - Label (`Ad creative preview`)
  - Image element with fixed crop (`object-fit: cover`)
  - Small helper text (`Analyzing this creative…`)
- If image fails to load, render compact fallback text.

## Data Flow Design

### Frontend payload

`runPipeline` sends:

- URL mode: `{ adUrl, pageUrl }`
- Upload mode: `{ adImageDataUrl, pageUrl }`

### Backend request parsing

`POST /api/enhance` accepts:

- `pageUrl: string` (required)
- `adUrl?: string`
- `adImageDataUrl?: string`

Validation rules:

1. `pageUrl` must exist and be public `http(s)`.
2. At least one ad source must be provided.
3. If `adUrl` provided, validate via `isPrivateOrUnsafeUrl`.
4. If `adImageDataUrl` provided, require it to start with `data:image/`.

Pipeline invocation:

- With uploaded image: `analyzeAd({ adImageUrl: "uploaded://local", adImageDataUrl })`
- With URL: `analyzeAd({ adImageUrl: adUrl })`

## Error Handling

- Frontend sets `urlError` for both URL and upload validation issues.
- Existing streamed backend errors continue to surface in `errorMsg`.
- Upload conversion failures show explicit message and do not start pipeline.

## Testing Strategy

Manual checks:

1. URL mode submits and runs pipeline normally.
2. Upload mode with valid image submits and runs pipeline.
3. Upload mode with non-image file is blocked client-side.
4. Running sidebar shows ad preview in both modes.
5. Demo button still works (URL mode).
6. API rejects requests with neither `adUrl` nor `adImageDataUrl`.

Build verification:

- Run `npm run build` and ensure route/app compile.

## Risks and Mitigations

- Large base64 payloads: acceptable for current demo flow; no extra infra required.
- Object URL leak risk: revoke previous object URL whenever file changes/reset.
- Validation drift: enforce both frontend and backend guardrails.
