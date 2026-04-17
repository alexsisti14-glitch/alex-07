import { and, eq, gte, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";

export interface UtilizationRow {
  userId: string;
  name: string;
  tasksCompleted: number;
  tasksOverdue: number;
  dealsWon: number;
  dealsLost: number;
  openPipelineValue: number;
}

export async function getUtilization(windowDays = 30): Promise<UtilizationRow[]> {
  const since = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000);

  const users = await db.select().from(schema.ghlUsers).where(eq(schema.ghlUsers.active, true));

  const completedTasks = await db
    .select({
      userId: schema.ghlTasks.assignedTo,
      c: sql<number>`count(*)`,
    })
    .from(schema.ghlTasks)
    .where(and(eq(schema.ghlTasks.completed, true), gte(schema.ghlTasks.completedAt, since)))
    .groupBy(schema.ghlTasks.assignedTo);

  const overdueTasks = await db
    .select({
      userId: schema.ghlTasks.assignedTo,
      c: sql<number>`count(*)`,
    })
    .from(schema.ghlTasks)
    .where(
      and(eq(schema.ghlTasks.completed, false), sql`${schema.ghlTasks.dueDate} < now()`),
    )
    .groupBy(schema.ghlTasks.assignedTo);

  const wonDeals = await db
    .select({ userId: schema.ghlOpportunities.assignedTo, c: sql<number>`count(*)` })
    .from(schema.ghlOpportunities)
    .where(and(eq(schema.ghlOpportunities.status, "won"), gte(schema.ghlOpportunities.updatedAt, since)))
    .groupBy(schema.ghlOpportunities.assignedTo);

  const lostDeals = await db
    .select({ userId: schema.ghlOpportunities.assignedTo, c: sql<number>`count(*)` })
    .from(schema.ghlOpportunities)
    .where(and(eq(schema.ghlOpportunities.status, "lost"), gte(schema.ghlOpportunities.updatedAt, since)))
    .groupBy(schema.ghlOpportunities.assignedTo);

  const openPipeline = await db
    .select({
      userId: schema.ghlOpportunities.assignedTo,
      v: sql<number>`coalesce(sum(${schema.ghlOpportunities.monetaryValue}), 0)`,
    })
    .from(schema.ghlOpportunities)
    .where(eq(schema.ghlOpportunities.status, "open"))
    .groupBy(schema.ghlOpportunities.assignedTo);

  const toMap = <T extends { userId: string | null }>(rows: T[]) =>
    new Map(rows.filter((r) => r.userId).map((r) => [r.userId as string, r]));

  const completedBy = toMap(completedTasks);
  const overdueBy = toMap(overdueTasks);
  const wonBy = toMap(wonDeals);
  const lostBy = toMap(lostDeals);
  const openBy = toMap(openPipeline);

  return users.map((u) => ({
    userId: u.id,
    name: u.name,
    tasksCompleted: Number(completedBy.get(u.id)?.c ?? 0),
    tasksOverdue: Number(overdueBy.get(u.id)?.c ?? 0),
    dealsWon: Number(wonBy.get(u.id)?.c ?? 0),
    dealsLost: Number(lostBy.get(u.id)?.c ?? 0),
    openPipelineValue: Number(openBy.get(u.id)?.v ?? 0),
  }));
}

export function toCsv(rows: UtilizationRow[]): string {
  const header = [
    "user_id",
    "name",
    "tasks_completed",
    "tasks_overdue",
    "deals_won",
    "deals_lost",
    "open_pipeline_value",
  ].join(",");
  const body = rows.map((r) =>
    [
      r.userId,
      JSON.stringify(r.name),
      r.tasksCompleted,
      r.tasksOverdue,
      r.dealsWon,
      r.dealsLost,
      r.openPipelineValue,
    ].join(","),
  );
  return [header, ...body].join("\n");
}
