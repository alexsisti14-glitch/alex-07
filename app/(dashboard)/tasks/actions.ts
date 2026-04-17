"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { updateTask, completeTask } from "@/lib/ghl/tasks";
import { getTeamWorkload, pickAssignee, proposeRebalance } from "@/lib/rules/assignment";

export async function reassignTask(formData: FormData) {
  const taskId = String(formData.get("taskId") ?? "");
  const toUserId = String(formData.get("toUserId") ?? "");
  if (!taskId || !toUserId) return;

  const [existing] = await db
    .select()
    .from(schema.ghlTasks)
    .where(eq(schema.ghlTasks.id, taskId))
    .limit(1);
  if (!existing?.contactId) return;

  // Push to GHL first; only mirror locally if the remote write succeeds.
  await updateTask(existing.contactId, taskId, { assignedTo: toUserId });

  await db
    .update(schema.ghlTasks)
    .set({ assignedTo: toUserId, updatedAt: new Date() })
    .where(eq(schema.ghlTasks.id, taskId));

  await db.insert(schema.assignmentsLog).values({
    id: randomUUID(),
    entityType: "task",
    entityId: taskId,
    fromUserId: existing.assignedTo ?? null,
    toUserId,
    reason: "manual",
  });

  revalidatePath("/tasks");
}

export async function completeTaskAction(formData: FormData) {
  const taskId = String(formData.get("taskId") ?? "");
  if (!taskId) return;
  const [existing] = await db
    .select()
    .from(schema.ghlTasks)
    .where(eq(schema.ghlTasks.id, taskId))
    .limit(1);
  if (!existing?.contactId) return;

  await completeTask(existing.contactId, taskId);
  await db
    .update(schema.ghlTasks)
    .set({ completed: true, completedAt: new Date() })
    .where(eq(schema.ghlTasks.id, taskId));
  revalidatePath("/tasks");
}

/**
 * Auto-assign any open tasks that currently have no assignee.
 * Round-robin respecting user_capacity.
 */
export async function autoAssignUnassigned() {
  const workload = await getTeamWorkload();

  const unassigned = await db
    .select()
    .from(schema.ghlTasks)
    .where(eq(schema.ghlTasks.completed, false));

  const truly = unassigned.filter((t) => !t.assignedTo && t.contactId);
  let assigned = 0;
  for (const t of truly) {
    const target = pickAssignee(workload);
    if (!target) break;
    await updateTask(t.contactId!, t.id, { assignedTo: target.userId });
    await db
      .update(schema.ghlTasks)
      .set({ assignedTo: target.userId })
      .where(eq(schema.ghlTasks.id, t.id));
    await db.insert(schema.assignmentsLog).values({
      id: randomUUID(),
      entityType: "task",
      entityId: t.id,
      fromUserId: null,
      toUserId: target.userId,
      reason: "auto_round_robin",
    });
    target.openTasks++;
    target.saturation = Math.max(
      target.openTasks / Math.max(1, target.capacityTasks),
      target.openDeals / Math.max(1, target.capacityDeals),
    );
    assigned++;
  }
  revalidatePath("/tasks");
  return { assigned };
}

export async function applyRebalance() {
  const suggestions = await proposeRebalance(10);
  for (const s of suggestions) {
    const [t] = await db
      .select()
      .from(schema.ghlTasks)
      .where(eq(schema.ghlTasks.id, s.taskId))
      .limit(1);
    if (!t?.contactId) continue;
    await updateTask(t.contactId, t.id, { assignedTo: s.toUserId });
    await db
      .update(schema.ghlTasks)
      .set({ assignedTo: s.toUserId })
      .where(eq(schema.ghlTasks.id, s.taskId));
    await db.insert(schema.assignmentsLog).values({
      id: randomUUID(),
      entityType: "task",
      entityId: s.taskId,
      fromUserId: s.fromUserId,
      toUserId: s.toUserId,
      reason: "capacity_rebalance",
    });
  }
  revalidatePath("/tasks");
  return { moved: suggestions.length };
}

