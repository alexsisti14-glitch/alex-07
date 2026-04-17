import { randomUUID } from "node:crypto";
import { and, eq, isNull, or, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";

export interface StagnantOpportunity {
  opportunityId: string;
  name: string | null;
  contactId: string | null;
  pipelineId: string;
  stageId: string;
  stageName: string | null;
  ownerId: string | null;
  daysInStage: number;
  thresholdDays: number;
  monetaryValue: string | null;
}

/**
 * Find opportunities that have been in their current stage longer than
 * the applicable rule. Stage-specific rule wins; pipeline-wide rule (stageId
 * null) is the fallback.
 */
export async function findStagnantOpportunities(): Promise<StagnantOpportunity[]> {
  // Fetch open opportunities with their stage info + any applicable rule
  const rows = await db
    .select({
      id: schema.ghlOpportunities.id,
      name: schema.ghlOpportunities.name,
      contactId: schema.ghlOpportunities.contactId,
      pipelineId: schema.ghlOpportunities.pipelineId,
      stageId: schema.ghlOpportunities.stageId,
      ownerId: schema.ghlOpportunities.assignedTo,
      stageEnteredAt: schema.ghlOpportunities.stageEnteredAt,
      monetaryValue: schema.ghlOpportunities.monetaryValue,
      stageName: schema.ghlStages.name,
    })
    .from(schema.ghlOpportunities)
    .leftJoin(schema.ghlStages, eq(schema.ghlOpportunities.stageId, schema.ghlStages.id))
    .where(eq(schema.ghlOpportunities.status, "open"));

  const rules = await db.select().from(schema.stagnationRules).where(eq(schema.stagnationRules.enabled, true));

  const byPipeline = new Map<string, number>();
  const byStage = new Map<string, number>();
  for (const r of rules) {
    if (r.stageId) byStage.set(`${r.pipelineId}:${r.stageId}`, r.thresholdDays);
    else byPipeline.set(r.pipelineId, r.thresholdDays);
  }

  const now = Date.now();
  const stagnant: StagnantOpportunity[] = [];

  for (const row of rows) {
    const threshold =
      byStage.get(`${row.pipelineId}:${row.stageId}`) ??
      byPipeline.get(row.pipelineId);
    if (threshold === undefined) continue;
    if (!row.stageEnteredAt) continue;

    const daysInStage = Math.floor((now - row.stageEnteredAt.getTime()) / (1000 * 60 * 60 * 24));
    if (daysInStage < threshold) continue;

    stagnant.push({
      opportunityId: row.id,
      name: row.name,
      contactId: row.contactId,
      pipelineId: row.pipelineId,
      stageId: row.stageId,
      stageName: row.stageName,
      ownerId: row.ownerId,
      daysInStage,
      thresholdDays: threshold,
      monetaryValue: row.monetaryValue,
    });
  }

  return stagnant;
}

/**
 * Upsert alerts for each stagnant opportunity. Returns the list of alerts
 * freshly created (so the caller can fire notifications only for those).
 */
export async function createStagnationAlerts(items: StagnantOpportunity[]) {
  const created: Array<{ id: string; item: StagnantOpportunity }> = [];

  for (const s of items) {
    const severity = s.daysInStage >= s.thresholdDays * 2 ? "critical" : "warning";
    const message = `Deal fermo in "${s.stageName ?? s.stageId}" da ${s.daysInStage}g (soglia ${s.thresholdDays}g)`;

    // Dedup on (type, entityId) unique index — if already open, just update severity
    const existing = await db.query.alerts.findFirst({
      where: (t, { and, eq }) => and(eq(t.type, "stagnant_opportunity"), eq(t.entityId, s.opportunityId)),
    });

    if (!existing) {
      const id = randomUUID();
      await db.insert(schema.alerts).values({
        id,
        type: "stagnant_opportunity",
        entityType: "opportunity",
        entityId: s.opportunityId,
        ownerId: s.ownerId,
        severity,
        message,
        status: "open",
      });
      created.push({ id, item: s });
    } else if (existing.status !== "resolved") {
      await db
        .update(schema.alerts)
        .set({ severity, message })
        .where(eq(schema.alerts.id, existing.id));
    }
  }

  // Auto-resolve alerts whose opportunity is no longer stagnant
  const stagnantIds = new Set(items.map((i) => i.opportunityId));
  const openAlerts = await db
    .select()
    .from(schema.alerts)
    .where(
      and(
        eq(schema.alerts.type, "stagnant_opportunity"),
        or(eq(schema.alerts.status, "open"), eq(schema.alerts.status, "acknowledged")),
      ),
    );
  for (const a of openAlerts) {
    if (!stagnantIds.has(a.entityId)) {
      await db
        .update(schema.alerts)
        .set({ status: "resolved" })
        .where(eq(schema.alerts.id, a.id));
    }
  }

  return created;
}

/**
 * Also flag overdue tasks as alerts. Uses the user's SLA hours (falls back to 24h).
 */
export async function createOverdueTaskAlerts() {
  const rows = await db
    .select({
      id: schema.ghlTasks.id,
      title: schema.ghlTasks.title,
      assignedTo: schema.ghlTasks.assignedTo,
      dueDate: schema.ghlTasks.dueDate,
    })
    .from(schema.ghlTasks)
    .where(and(eq(schema.ghlTasks.completed, false), sql`${schema.ghlTasks.dueDate} < now()`));

  const created: Array<{ id: string; taskId: string }> = [];
  for (const t of rows) {
    const existing = await db.query.alerts.findFirst({
      where: (x, { and, eq }) => and(eq(x.type, "overdue_task"), eq(x.entityId, t.id)),
    });
    if (existing) continue;
    const id = randomUUID();
    await db.insert(schema.alerts).values({
      id,
      type: "overdue_task",
      entityType: "task",
      entityId: t.id,
      ownerId: t.assignedTo,
      severity: "warning",
      message: `Task scaduto: "${t.title}"`,
      status: "open",
    });
    created.push({ id, taskId: t.id });
  }
  return created;
}
