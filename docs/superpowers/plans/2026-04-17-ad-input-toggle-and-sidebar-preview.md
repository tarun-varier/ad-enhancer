# Ad Input Toggle + Sidebar Preview Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a toggle-based ad input mode (URL or uploaded image) and show an ad preview in the sidebar while the pipeline is running.

**Architecture:** Keep the existing single streaming endpoint and extend its request contract to accept either `adUrl` or `adImageDataUrl`. Update the client form state in `app/page.tsx` to support two input modes, convert uploaded files to data URLs client-side, and pass a unified payload into the existing pipeline execution path. Add a lightweight sidebar preview card using the same selected source.

**Tech Stack:** Next.js App Router, React client state/hooks, TypeScript, existing SSE stream pipeline.

---

## File Structure and Responsibilities

- Modify: `app/page.tsx`
  - Add ad input mode toggle state.
  - Add upload-file state and data URL conversion logic.
  - Update form validation and payload creation.
  - Render sidebar ad preview while running.
- Modify: `app/api/enhance/route.ts`
  - Accept optional `adImageDataUrl` in request body.
  - Validate either `adUrl` or `adImageDataUrl` is provided.
  - Route call to `analyzeAd()` with chosen source.
- Optional tiny type helper local to `app/page.tsx`
  - Keep payload shape explicit to avoid `any` drift.
- Verify: `npm run build`

## Chunk 1: Backend Contract Update

### Task 1: Accept uploaded ad image data URLs in enhance API

**Files:**
- Modify: `app/api/enhance/route.ts`

- [ ] **Step 1: Write a small failing guard expectation (manual/logic-first in this repo)**

Document expected behavior directly in code comments near validation block before implementation:

- request with `{ pageUrl, adImageDataUrl }` should be accepted.
- request with neither ad source should return 400.

- [ ] **Step 2: Expand request body type**

Update request body typing from:

```ts
let body: { adUrl?: string; pageUrl?: string };
```

to:

```ts
let body: { adUrl?: string; adImageDataUrl?: string; pageUrl?: string };
```

- [ ] **Step 3: Add validation for dual-source ad input**

Implement:

```ts
const { adUrl, adImageDataUrl, pageUrl } = body;

if (!pageUrl) return jsonError("pageUrl is required", 400);
if (!adUrl && !adImageDataUrl) {
  return jsonError("Provide either adUrl or adImageDataUrl", 400);
}
if (adUrl && isPrivateOrUnsafeUrl(adUrl)) {
  return jsonError("adUrl must be a public http(s) URL.", 400);
}
if (adImageDataUrl && !adImageDataUrl.startsWith("data:image/")) {
  return jsonError("adImageDataUrl must be a valid image data URL.", 400);
}
```

- [ ] **Step 4: Route to analyzeAd with the active source**

Replace current call:

```ts
const adAnalysis = await analyzeAd({ adImageUrl: adUrl });
```

with:

```ts
const adAnalysis = await analyzeAd(
  adImageDataUrl
    ? { adImageUrl: "uploaded://local", adImageDataUrl }
    : { adImageUrl: adUrl as string }
);
```

- [ ] **Step 5: Commit**

```bash
git add app/api/enhance/route.ts
git commit -m "feat: accept uploaded ad image data URLs in enhance API"
```

## Chunk 2: Frontend Ad Input Toggle + Upload Flow

### Task 2: Add ad input mode toggle and upload state

**Files:**
- Modify: `app/page.tsx`

- [ ] **Step 1: Add mode and upload-related types/state**

Add near existing type/state definitions:

```ts
type AdInputMode = "url" | "upload";

const [adInputMode, setAdInputMode] = useState<AdInputMode>("url");
const [adImageDataUrl, setAdImageDataUrl] = useState("");
const [adPreviewUrl, setAdPreviewUrl] = useState("");
const [adFileName, setAdFileName] = useState("");
```

- [ ] **Step 2: Add file-to-data-url helper**

Inside component:

```ts
const fileToDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === "string"
        ? resolve(reader.result)
        : reject(new Error("Failed to read file."));
    reader.onerror = () => reject(new Error("Failed to read file."));
    reader.readAsDataURL(file);
  });
```

- [ ] **Step 3: Add object URL cleanup effect**

Track and revoke previous object URLs:

```ts
const objectUrlRef = useRef<string | null>(null);
useEffect(() => {
  return () => {
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
  };
}, []);
```

- [ ] **Step 4: Add file input handler**

Implement async handler:

```ts
async function handleAdFileChange(file: File | null) {
  if (!file) {
    setAdImageDataUrl("");
    setAdFileName("");
    setAdPreviewUrl("");
    return;
  }
  if (!file.type.startsWith("image/")) {
    setUrlError("Please upload a valid image file.");
    return;
  }
  const dataUrl = await fileToDataUrl(file);
  if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
  objectUrlRef.current = URL.createObjectURL(file);
  setAdImageDataUrl(dataUrl);
  setAdFileName(file.name);
  setAdPreviewUrl(objectUrlRef.current);
}
```

- [ ] **Step 5: Commit**

```bash
git add app/page.tsx
git commit -m "feat: add ad input mode and upload state handling"
```

### Task 3: Update submit logic for dual-mode payload

**Files:**
- Modify: `app/page.tsx`

- [ ] **Step 1: Introduce payload type for runPipeline**

```ts
type AdPayload = { adUrl: string } | { adImageDataUrl: string };
```

- [ ] **Step 2: Update runPipeline signature and request body**

From:

```ts
const runPipeline = useCallback(async (ad: string, pg: string) => {
  ...
  body: JSON.stringify({ adUrl: ad, pageUrl: pg })
```

To:

```ts
const runPipeline = useCallback(async (adPayload: AdPayload, pg: string) => {
  ...
  body: JSON.stringify({ pageUrl: pg, ...adPayload })
```

- [ ] **Step 3: Update handleSubmit validation by mode**

Implement branch:

```ts
if (adInputMode === "url") {
  if (!adUrl.startsWith("http")) { ... }
  runPipeline({ adUrl }, pageUrl);
} else {
  if (!adImageDataUrl) { ... }
  runPipeline({ adImageDataUrl }, pageUrl);
}
```

- [ ] **Step 4: Keep demo path URL-based and reset mode**

Set URL mode for demo and call:

```ts
setAdInputMode("url");
runPipeline({ adUrl: ad }, pg);
```

- [ ] **Step 5: Commit**

```bash
git add app/page.tsx
git commit -m "feat: submit enhance pipeline with url or uploaded image payload"
```

## Chunk 3: UI Rendering (Toggle + Preview Card)

### Task 4: Render toggle and conditional ad input controls

**Files:**
- Modify: `app/page.tsx`

- [ ] **Step 1: Add segmented toggle UI in form**

Add two buttons above ad input:

```tsx
<div className="...">
  <button type="button" onClick={() => setAdInputMode("url")}>Image URL</button>
  <button type="button" onClick={() => setAdInputMode("upload")}>Upload image</button>
</div>
```

- [ ] **Step 2: Render URL input only in url mode**

Wrap existing ad URL field with `adInputMode === "url"`.

- [ ] **Step 3: Render file input only in upload mode**

Add:

```tsx
<input
  type="file"
  accept="image/*"
  onChange={async (e) => {
    const file = e.currentTarget.files?.[0] ?? null;
    await handleAdFileChange(file);
  }}
/>
```

and file name label when present.

- [ ] **Step 4: Add small clear/reset behavior on mode switch**

When switching to URL mode, keep upload data but clear upload-specific errors.
When switching to upload mode, keep URL value but clear URL-specific errors.

- [ ] **Step 5: Commit**

```bash
git add app/page.tsx
git commit -m "feat: add toggle-based ad url vs file upload inputs"
```

### Task 5: Add sidebar ad preview during running phase

**Files:**
- Modify: `app/page.tsx`

- [ ] **Step 1: Derive active preview source**

```ts
const runningAdPreviewSrc =
  adInputMode === "upload" ? adPreviewUrl : adUrl;
```

- [ ] **Step 2: Render preview card while running**

Under running/analysis-related sidebar sections:

```tsx
{phase === "running" && runningAdPreviewSrc && (
  <div className="sidebar-section ...">
    <div className="label-sm">Ad creative preview</div>
    <img src={runningAdPreviewSrc} ... />
    <div className="label-sm">Analyzing this creative…</div>
  </div>
)}
```

- [ ] **Step 3: Add load-failure fallback**

Hide broken image and show compact fallback text when `onError` fires.

- [ ] **Step 4: Verify visual hierarchy remains intact**

Ensure preview section appears after pipeline status but before ad analysis chip section.

- [ ] **Step 5: Commit**

```bash
git add app/page.tsx
git commit -m "feat: show ad preview in sidebar during analysis"
```

## Chunk 4: Verification

### Task 6: Validate behavior and build

**Files:**
- Verify only

- [ ] **Step 1: URL mode manual check**

Run app, submit with URL mode, confirm normal pipeline completion.

- [ ] **Step 2: Upload mode manual check**

Upload valid image, submit, confirm pipeline starts and runs.

- [ ] **Step 3: Validation checks**

Try upload with non-image (or spoof type), ensure client error shown.
Try submit upload mode with no file, ensure client error shown.

- [ ] **Step 4: Build verification**

Run: `npm run build`
Expected: successful Next.js build with `ƒ /api/enhance` and no type errors.

- [ ] **Step 5: Final commit**

```bash
git add app/page.tsx app/api/enhance/route.ts
git commit -m "feat: support uploaded ad images and running-stage ad preview"
```

---

Plan complete and saved to `docs/superpowers/plans/2026-04-17-ad-input-toggle-and-sidebar-preview.md`. Ready to execute?
