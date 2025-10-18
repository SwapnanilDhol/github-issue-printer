import { NextResponse } from "next/server";
import { issueEventBus } from "@/lib/issueEvents";

export async function POST(request: Request) {
  const payload = await request.json();

  const action = payload.action;
  const repoFullName = payload.repository?.full_name as string | undefined;
  const issue = payload.issue as Record<string, any> | undefined;

  if (action === "opened" && repoFullName && issue) {
    issueEventBus.emitIssue({
      repoFullName,
      issue: {
        ...issue,
        repository_path: repoFullName
      },
      receivedAt: Date.now()
    });
  }

  return NextResponse.json({ ok: true });
}

export function GET() {
  return NextResponse.json({
    ok: true,
    status: "listening",
    note: "Configure GitHub to POST to this route."
  });
}
