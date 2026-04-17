import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";

export interface WorkloadRow {
  userId: string;
  name: string;
  openTasks: number;
  overdueTasks: number;
  openDeals: number;
  capacityTasks: number;
  capacityDeals: number;
  saturation: number; // 0-1+, >1 = over capacity
}

export async function getTeamWorkload(): Promise<WorkloadRow[]> {
  const users = await db.select().from(schema.ghlUsers).where(eq(schema.ghlUsers.active, true));
  const capacities = await db.select().from(schema.userCapacity);
  const capacityById = new Map(capacities.map((c) => [c.userId, c]));

  const tasks = await db
    .select({
      userId: schema.ghlTasks.assignedTo,
      openTasks: sql<number>`count(*) filter (where ${schema.ghlTasks.completed} = false)`.as("open_tasks"),
      overdueTasks: sql<number>`count(*) filter (where ${schema.ghlTasks.completed} = false and ${schema.ghlTasks.dueDate} < now())`.as(
        "overdue_tasks",
      ),
    })
    .from(schema.ghlTasks)
    .groupBy(schema.ghlTasks.assignedTo);

  const taskByUser = new Map(tasks.filter((r) => r.userId).map((r) => [r.userId!, r]));

  const deals = await db
    .select({
      userId: schema.ghlOpportunities.assignedTo,
      openDeals: sql<number>`count(*)`.as("open_deals"),
    })
    .from(schema.ghlOpportunities)
    .where(eq(schema.ghlOpportunities.status, "open"))
    .groupBy(schema.ghlOpportunities.assignedTo);

  const dealByUser = new Map(deals.filter((r) => r.userId).map((r) => [r.userId!, r]));

  return users.map((u) => {
    const cap = capacityById.get(u.id);
    const capacityTasks = cap?.maxActiveTasks ?? 10;
    const capacityDeals = cap?.maxActiveDeals ?? 20;
    const openTasks = Number(taskByUser.get(u.id)?.openTasks ?? 0);
    const overdueTasks = Number(taskByUser.get(u.id)?.overdueTasks ?? 0);
    const openDeals = Number(dealByUser.get(u.id)?.openDeals ?? 0);
    const saturation = Math.max(openTasks / Math.max(1, capacityTasks), openDeals / Math.max(1, capacityDeals));
    return {
      userId: u.id,
      name: u.name,
      openTasks,
      overdueTasks,
      openDeals,
      capacityTasks,
      capacityDeals,
      saturation,
    };
  });
}

/**
 * Pick the next user in a round-robin that respects capacity.
 * Eligibility = saturation < 1 (below capacity). Ties broken by lowest openTasks.
 * `excludeUserIds` is useful when you want to avoid reassigning to the same person.
 */
export function pickAssignee(workload: WorkloadRow[], excludeUserIds: string[] = []): WorkloadRow | null {
  const excluded = new Set(excludeUserIds);
  const eligible = workload.filter((w) => !excluded.has(w.userId) && w.saturation < 1);
  if (eligible.length === 0) {
    // Nobody below capacity — fall back to least-loaded person overall.
    const all = workload.filter((w) => !excluded.has(w.userId));
    if (all.length === 0) return null;
    return all.sort((a, b) => a.saturation - b.saturation)[0]!;
  }
  return eligible.sort((a, b) => a.openTasks - b.openTasks)[0]!;
}

/**
 * Propose a batch of reassignments to rebalance currently overloaded members.
 * Returns a list of (taskId, fromUserId, toUserId) suggestions; doesn't apply them.
 */
export async function proposeRebalance(maxSuggestions = 10) {
  const workload = await getTeamWorkload();
  const overloaded = workload.filter((w) => w.saturation > 1);
  if (overloaded.length === 0) return [];

  const suggestions: Array<{ taskId: string; fromUserId: string; toUserId: string }> = [];
  for (const over of overloaded) {
    // Take the most recent open, non-overdue tasks from the overloaded user
    const tasks = await db
      .select({ id: schema.ghlTasks.id })
      .from(schema.ghlTasks)
      .where(and(eq(schema.ghlTasks.assignedTo, over.userId), eq(schema.ghlTasks.completed, false)))
      .orderBy(schema.ghlTasks.dueDate)
      .limit(5);

    for (const t of tasks) {
      if (suggestions.length >= maxSuggestions) break;
      const target = pickAssignee(workload, [over.userId]);
      if (!target) break;
      suggestions.push({ taskId: t.id, fromUserId: over.userId, toUserId: target.userId });
      // Reflect the imagined move so the next iteration sees reduced pressure
      target.openTasks += 1;
      target.saturation = Math.max(
        target.openTasks / Math.max(1, target.capacityTasks),
        target.openDeals / Math.max(1, target.capacityDeals),
      );
      over.openTasks -= 1;
      over.saturation = Math.max(
        over.openTasks / Math.max(1, over.capacityTasks),
        over.openDeals / Math.max(1, over.capacityDeals),
      );
    }
  }
  return suggestions;
}

