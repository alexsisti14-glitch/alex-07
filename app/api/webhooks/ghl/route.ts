import { NextRequest, NextResponse } from "next/server";
import { WebhookEnvelope, processWebhook } from "@/lib/ghl/webhooks";

export const runtime = "nodejs";

/**
 * GHL webhook entrypoint.
 *
 * Signature: GHL sends a shared-secret header. We compare in constant time.
 * Configure the same secret on GHL side (Settings → Webhooks) and in
 * GHL_WEBHOOK_SECRET.
 */
export async function POST(req: NextRequest) {
  const secret = process.env.GHL_WEBHOOK_SECRET;
  if (secret) {
    const provided = req.headers.get("x-ghl-signature") ?? req.headers.get("x-webhook-secret");
    if (!provided || !timingSafeEq(provided, secret)) {
      return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
    }
  }

  const raw = await req.json();
  const parsed = WebhookEnvelope.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "invalid payload" }, { status: 400 });
  }

  try {
    await processWebhook(parsed.data);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "unknown";
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}

function timingSafeEq(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
