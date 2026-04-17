import { NextRequest } from "next/server";
import { analyzeAd } from "@/lib/agents/adAnalyzer";
import { extractPageStructure } from "@/lib/agents/pageExtractor";
import { generateEditScript } from "@/lib/agents/croPersonalizer";
import { applyEdits } from "@/lib/agents/editExecutor";
import { verifyAndScore } from "@/lib/agents/uiVerifier";
import { isPrivateOrUnsafeUrl } from "@/lib/utils";

export const maxDuration = 60;
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  let body: { adUrl?: string; adImageDataUrl?: string; pageUrl?: string };
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON body", 400);
  }

  const { adUrl, adImageDataUrl, pageUrl } = body;

  if (!pageUrl) {
    return jsonError("pageUrl is required", 400);
  }
  if (!adUrl && !adImageDataUrl) {
    return jsonError("Provide either adUrl or adImageDataUrl", 400);
  }
  if (adUrl && isPrivateOrUnsafeUrl(adUrl)) {
    return jsonError("adUrl must be a public http(s) URL.", 400);
  }
  if (isPrivateOrUnsafeUrl(pageUrl)) {
    return jsonError("pageUrl must be a public http(s) URL.", 400);
  }
  if (adImageDataUrl && !adImageDataUrl.startsWith("data:image/")) {
    return jsonError("adImageDataUrl must be a valid image data URL.", 400);
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: Record<string, unknown>) => {
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ event, ...data })}\n\n`)
        );
      };

      try {
        send("progress", {
          step: 1,
          total: 5,
          message: "🔍 Analyzing ad creative...",
        });
        const adAnalysis = await analyzeAd(
          adImageDataUrl
            ? { adImageUrl: "uploaded://local", adImageDataUrl }
            : { adImageUrl: adUrl as string }
        );
        send("progress", {
          step: 1,
          total: 5,
          message: "✅ Ad analyzed",
          data: adAnalysis,
        });

        send("progress", {
          step: 2,
          total: 5,
          message: "📄 Extracting page structure...",
        });
        const { structure: pageStructure, truncated } =
          await extractPageStructure(pageUrl);
        send("progress", {
          step: 2,
          total: 5,
          message: truncated
            ? "✅ Page structure mapped (HTML truncated at 500KB)"
            : "✅ Page structure mapped",
        });

        send("progress", {
          step: 3,
          total: 5,
          message: "🧠 Generating personalization strategy...",
        });
        const editScript = await generateEditScript(adAnalysis, pageStructure);
        send("progress", {
          step: 3,
          total: 5,
          message: `✅ ${editScript.edits.length} targeted edits generated`,
        });

        send("progress", {
          step: 4,
          total: 5,
          message: "⚙️ Applying surgical patches...",
        });
        const patchedHtml = applyEdits(
          pageStructure.rawHtml,
          editScript,
          pageStructure,
          pageUrl
        );
        send("progress", {
          step: 4,
          total: 5,
          message: "✅ Patches applied cleanly",
        });

        send("progress", {
          step: 5,
          total: 5,
          message: "✔️ Verifying output quality...",
        });
        const verification = await verifyAndScore(
          pageStructure.rawHtml,
          patchedHtml,
          editScript,
          adAnalysis
        );
        send("progress", {
          step: 5,
          total: 5,
          message: "✅ Quality verified",
        });

        send("complete", {
          adAnalysis,
          editScript,
          verification,
          patchedHtmlBase64: Buffer.from(patchedHtml).toString("base64"),
          originalUrl: pageUrl,
        });
      } catch (error) {
        send("error", {
          message: error instanceof Error ? error.message : "Pipeline failed",
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

function jsonError(message: string, status: number) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
