"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { bootstrapSync } from "@/lib/sync/bootstrap";

export async function runBootstrap() {
  await bootstrapSync();
  revalidatePath("/setup");
}

export async function saveStagnationRule(formData: FormData) {
  const pipelineId = String(formData.get("pipelineId") ?? "");
  const stageIdRaw = formData.get("stageId");
  const stageId = stageIdRaw ? String(stageIdRaw) : null;
  const thresholdRaw = String(formData.get("thresholdDays") ?? "");
  if (!pipelineId) return;

  // Empty threshold on a stage-specific rule → delete (inherit pipeline default).
  if (stageId && thresholdRaw === "") {
    await db
      .delete(schema.stagnationRules)
      .where(and(eq(schema.stagnationRules.pipelineId, pipelineId), eq(schema.stagnationRules.stageId, stageId)));
    revalidatePath("/setup");
    return;
  }

  const thresholdDays = Number.parseInt(thresholdRaw, 10);
  if (!Number.isFinite(thresholdDays) || thresholdDays < 0) return;

  const existing = await db
    .select()
    .from(schema.stagnationRules)
    .where(
      and(
        eq(schema.stagnationRules.pipelineId, pipelineId),
        stageId ? eq(schema.stagnationRules.stageId, stageId) : isNull(schema.stagnationRules.stageId),
      ),
    );

  if (existing[0]) {
    await db
      .update(schema.stagnationRules)
      .set({ thresholdDays, enabled: true })
      .where(eq(schema.stagnationRules.id, existing[0].id));
  } else {
    await db.insert(schema.stagnationRules).values({
      id: randomUUID(),
      pipelineId,
      stageId,
      thresholdDays,
      enabled: true,
    });
  }
  revalidatePath("/setup");
}

export async function saveCapacity(formData: FormData) {
  const userId = String(formData.get("userId") ?? "");
  if (!userId) return;
  const maxActiveTasks = Number.parseInt(String(formData.get("maxActiveTasks") ?? "10"), 10);
  const maxActiveDeals = Number.parseInt(String(formData.get("maxActiveDeals") ?? "20"), 10);
  const slaHours = Number.parseInt(String(formData.get("slaHours") ?? "24"), 10);

  await db
    .insert(schema.userCapacity)
    .values({ userId, maxActiveTasks, maxActiveDeals, slaHours })
    .onConflictDoUpdate({
      target: schema.userCapacity.userId,
      set: { maxActiveTasks, maxActiveDeals, slaHours },
    });
  revalidatePath("/setup");
  revalidatePath("/tasks");
}
