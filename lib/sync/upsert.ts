import { randomUUID } from "node:crypto";
import { db, schema } from "@/lib/db";
import { eq } from "drizzle-orm";
import type { GhlContact, GhlOpportunity, GhlTask, GhlUser } from "@/lib/ghl/types";

function parseDate(v?: string | null): Date | null {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

export async function upsertContact(c: GhlContact) {
  await db
    .insert(schema.ghlContacts)
    .values({
      id: c.id,
      firstName: c.firstName ?? null,
      lastName: c.lastName ?? null,
      email: c.email ?? null,
      phone: c.phone ?? null,
      companyName: c.companyName ?? null,
      tags: c.tags ?? [],
      ownerId: c.assignedTo ?? null,
      source: c.source ?? null,
      lastActivityAt: parseDate(c.lastActivityDate),
      createdAt: parseDate(c.dateAdded),
      updatedAt: parseDate(c.dateUpdated),
      syncedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: schema.ghlContacts.id,
      set: {
        firstName: c.firstName ?? null,
        lastName: c.lastName ?? null,
        email: c.email ?? null,
        phone: c.phone ?? null,
        companyName: c.companyName ?? null,
        tags: c.tags ?? [],
        ownerId: c.assignedTo ?? null,
        source: c.source ?? null,
        lastActivityAt: parseDate(c.lastActivityDate),
        updatedAt: parseDate(c.dateUpdated),
        syncedAt: new Date(),
      },
    });
}

/**
 * Upsert an opportunity. If the stage changed we append a row to
 * opportunity_stage_history and bump stage_entered_at — this is what
 * stagnation detection relies on.
 */
export async function upsertOpportunity(o: GhlOpportunity) {
  const now = new Date();
  const existing = await db
    .select({ stageId: schema.ghlOpportunities.stageId, stageEnteredAt: schema.ghlOpportunities.stageEnteredAt })
    .from(schema.ghlOpportunities)
    .where(eq(schema.ghlOpportunities.id, o.id))
    .limit(1);

  const prevStage = existing[0]?.stageId;
  const stageChanged = prevStage !== undefined && prevStage !== o.pipelineStageId;
  const stageEnteredAt = stageChanged || existing.length === 0
    ? now
    : existing[0]?.stageEnteredAt ?? now;

  await db
    .insert(schema.ghlOpportunities)
    .values({
      id: o.id,
      contactId: o.contactId ?? null,
      pipelineId: o.pipelineId,
      stageId: o.pipelineStageId,
      name: o.name ?? null,
      status: o.status ?? "open",
      monetaryValue: o.monetaryValue != null ? String(o.monetaryValue) : null,
      assignedTo: o.assignedTo ?? null,
      stageEnteredAt,
      createdAt: parseDate(o.createdAt),
      updatedAt: parseDate(o.updatedAt),
      syncedAt: now,
    })
    .onConflictDoUpdate({
      target: schema.ghlOpportunities.id,
      set: {
        contactId: o.contactId ?? null,
        pipelineId: o.pipelineId,
        stageId: o.pipelineStageId,
        name: o.name ?? null,
        status: o.status ?? "open",
        monetaryValue: o.monetaryValue != null ? String(o.monetaryValue) : null,
        assignedTo: o.assignedTo ?? null,
        stageEnteredAt,
        updatedAt: parseDate(o.updatedAt),
        syncedAt: now,
      },
    });

  if (stageChanged) {
    await db.insert(schema.opportunityStageHistory).values({
      id: randomUUID(),
      opportunityId: o.id,
      fromStageId: prevStage ?? null,
      toStageId: o.pipelineStageId,
      changedAt: now,
    });
  }
}

export async function upsertTask(t: GhlTask) {
  const now = new Date();
  await db
    .insert(schema.ghlTasks)
    .values({
      id: t.id,
      contactId: t.contactId ?? null,
      title: t.title,
      body: t.body ?? null,
      assignedTo: t.assignedTo ?? null,
      dueDate: parseDate(t.dueDate),
      completed: t.completed ?? false,
      completedAt: t.completed ? now : null,
      createdAt: parseDate(t.dateAdded),
      updatedAt: parseDate(t.dateUpdated),
      syncedAt: now,
    })
    .onConflictDoUpdate({
      target: schema.ghlTasks.id,
      set: {
        contactId: t.contactId ?? null,
        title: t.title,
        body: t.body ?? null,
        assignedTo: t.assignedTo ?? null,
        dueDate: parseDate(t.dueDate),
        completed: t.completed ?? false,
        completedAt: t.completed ? now : null,
        updatedAt: parseDate(t.dateUpdated),
        syncedAt: now,
      },
    });
}

export async function upsertUser(u: GhlUser) {
  const name = u.name ?? [u.firstName, u.lastName].filter(Boolean).join(" ").trim() || u.email || u.id;
  await db
    .insert(schema.ghlUsers)
    .values({
      id: u.id,
      name,
      email: u.email ?? null,
      role: u.roles?.role ?? null,
      active: !u.deleted,
      syncedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: schema.ghlUsers.id,
      set: { name, email: u.email ?? null, role: u.roles?.role ?? null, active: !u.deleted, syncedAt: new Date() },
    });
}
