import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { upsertContact, upsertOpportunity, upsertTask } from "@/lib/sync/upsert";
import type { GhlContact, GhlOpportunity, GhlTask } from "./types";

/**
 * GHL sends webhook events whose shape varies per event type. We discriminate
 * on `type` and dispatch to the matching upsert. Every event carries a
 * `webhookId` (or `id`) used for idempotency via webhook_events.
 */
export const WebhookEnvelope = z
  .object({
    type: z.string(),
    webhookId: z.string().optional(),
    id: z.string().optional(),
    locationId: z.string().optional(),
    timestamp: z.string().optional(),
  })
  .passthrough();

export type WebhookEnvelope = z.infer<typeof WebhookEnvelope>;

export function eventId(ev: WebhookEnvelope): string {
  return ev.webhookId ?? ev.id ?? `${ev.type}-${ev.timestamp ?? Date.now()}`;
}

export async function processWebhook(ev: WebhookEnvelope): Promise<void> {
  const id = eventId(ev);

  const existing = await db.query.webhookEvents.findFirst({
    where: (t, { eq }) => eq(t.id, id),
  });
  if (existing?.processedAt) return;

  await db
    .insert(schema.webhookEvents)
    .values({ id, type: ev.type, payload: ev as object })
    .onConflictDoNothing();

  try {
    await dispatch(ev);
    await db
      .update(schema.webhookEvents)
      .set({ processedAt: new Date() })
      .where(eq(schema.webhookEvents.id, id));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    await db
      .update(schema.webhookEvents)
      .set({ error: msg })
      .where(eq(schema.webhookEvents.id, id));
    throw err;
  }
}

async function dispatch(ev: WebhookEnvelope) {
  switch (ev.type) {
    case "ContactCreate":
    case "ContactUpdate":
    case "ContactDelete": {
      const contact = (ev as unknown as { contact?: GhlContact }).contact
        ?? (ev as unknown as GhlContact);
      if (contact?.id) await upsertContact(contact);
      return;
    }
    case "OpportunityCreate":
    case "OpportunityUpdate":
    case "OpportunityStatusUpdate":
    case "OpportunityStageChange": {
      const opp = (ev as unknown as { opportunity?: GhlOpportunity }).opportunity
        ?? (ev as unknown as GhlOpportunity);
      if (opp?.id) await upsertOpportunity(opp);
      return;
    }
    case "TaskCreate":
    case "TaskUpdate":
    case "TaskComplete": {
      const task = (ev as unknown as { task?: GhlTask }).task
        ?? (ev as unknown as GhlTask);
      if (task?.id) await upsertTask(task);
      return;
    }
    default:
      return;
  }
}
