import { NextRequest } from "next/server";
import { issueEventBus, IssueEventPayload } from "@/lib/issueEvents";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const repo = searchParams.get("repo");

  if (!repo) {
    return new Response(JSON.stringify({ ok: false, error: "repo param required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" }
    });
  }

  const encoder = new TextEncoder();

  let cleanup: (() => void) | null = null;

  const stream = new ReadableStream({
    start(controller) {
      const write = (data: string) => controller.enqueue(encoder.encode(data));

      const listener = (event: IssueEventPayload) => {
        if (event.repoFullName !== repo) {
          return;
        }

        write(`event: issue\n`);
        write(`data: ${JSON.stringify(event.issue)}\n\n`);
      };

      issueEventBus.onIssue(listener);

      write(`event: ready\ndata: connected\n\n`);

      const heartbeat = setInterval(() => {
        write(`event: ping\ndata: keep-alive\n\n`);
      }, 25000);

      const abort = request.signal;
      const abortHandler = () => {
        cleanup?.();
        controller.close();
      };

      abort.addEventListener("abort", abortHandler);

      cleanup = () => {
        clearInterval(heartbeat);
        issueEventBus.offIssue(listener);
        abort.removeEventListener("abort", abortHandler);
      };
    },
    cancel() {
      cleanup?.();
    }
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      Connection: "keep-alive",
      "Cache-Control": "no-cache, no-transform"
    }
  });
}
