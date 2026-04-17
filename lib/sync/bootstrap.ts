import { db, schema } from "@/lib/db";
import { listContacts } from "@/lib/ghl/contacts";
import { listOpportunities, listPipelines } from "@/lib/ghl/opportunities";
import { searchTasks } from "@/lib/ghl/tasks";
import { listLocationUsers } from "@/lib/ghl/users";
import { upsertContact, upsertOpportunity, upsertTask, upsertUser } from "./upsert";

export interface SyncResult {
  entity: string;
  processed: number;
  durationMs: number;
  error?: string;
}

async function markSync(entity: string, result: { processed: number; error?: string }) {
  await db
    .insert(schema.syncState)
    .values({
      entity,
      lastSyncedAt: new Date(),
      lastResult: { inserted: 0, updated: result.processed, error: result.error },
    })
    .onConflictDoUpdate({
      target: schema.syncState.entity,
      set: {
        lastSyncedAt: new Date(),
        lastResult: { inserted: 0, updated: result.processed, error: result.error },
      },
    });
}

export async function syncUsers(): Promise<SyncResult> {
  const start = Date.now();
  let processed = 0;
  try {
    const users = await listLocationUsers();
    for (const u of users) {
      await upsertUser(u);
      processed++;
    }
    await markSync("users", { processed });
    return { entity: "users", processed, durationMs: Date.now() - start };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    await markSync("users", { processed, error });
    return { entity: "users", processed, durationMs: Date.now() - start, error };
  }
}

export async function syncPipelines(): Promise<SyncResult> {
  const start = Date.now();
  let processed = 0;
  try {
    const pipelines = await listPipelines();
    for (const p of pipelines) {
      await db
        .insert(schema.ghlPipelines)
        .values({ id: p.id, name: p.name })
        .onConflictDoUpdate({ target: schema.ghlPipelines.id, set: { name: p.name, syncedAt: new Date() } });
      for (const s of p.stages) {
        await db
          .insert(schema.ghlStages)
          .values({ id: s.id, pipelineId: p.id, name: s.name, position: s.position })
          .onConflictDoUpdate({
            target: schema.ghlStages.id,
            set: { pipelineId: p.id, name: s.name, position: s.position },
          });
      }
      processed++;
    }
    await markSync("pipelines", { processed });
    return { entity: "pipelines", processed, durationMs: Date.now() - start };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    await markSync("pipelines", { processed, error });
    return { entity: "pipelines", processed, durationMs: Date.now() - start, error };
  }
}

export async function syncContacts(since?: Date): Promise<SyncResult> {
  const start = Date.now();
  let processed = 0;
  try {
    for await (const batch of listContacts({ updatedAfter: since })) {
      for (const c of batch) {
        await upsertContact(c);
        processed++;
      }
    }
    await markSync("contacts", { processed });
    return { entity: "contacts", processed, durationMs: Date.now() - start };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    await markSync("contacts", { processed, error });
    return { entity: "contacts", processed, durationMs: Date.now() - start, error };
  }
}

export async function syncOpportunities(): Promise<SyncResult> {
  const start = Date.now();
  let processed = 0;
  try {
    for await (const batch of listOpportunities()) {
      for (const o of batch) {
        await upsertOpportunity(o);
        processed++;
      }
    }
    await markSync("opportunities", { processed });
    return { entity: "opportunities", processed, durationMs: Date.now() - start };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    await markSync("opportunities", { processed, error });
    return { entity: "opportunities", processed, durationMs: Date.now() - start, error };
  }
}

export async function syncTasks(): Promise<SyncResult> {
  const start = Date.now();
  let processed = 0;
  try {
    for await (const batch of searchTasks()) {
      for (const t of batch) {
        await upsertTask(t);
        processed++;
      }
    }
    await markSync("tasks", { processed });
    return { entity: "tasks", processed, durationMs: Date.now() - start };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    await markSync("tasks", { processed, error });
    return { entity: "tasks", processed, durationMs: Date.now() - start, error };
  }
}

/**
 * Full bootstrap: run once from setup wizard. Order matters —
 * users and pipelines first so opportunities/tasks resolve their foreign refs.
 */
export async function bootstrapSync(): Promise<SyncResult[]> {
  const results: SyncResult[] = [];
  results.push(await syncUsers());
  results.push(await syncPipelines());
  results.push(await syncContacts());
  results.push(await syncOpportunities());
  results.push(await syncTasks());
  return results;
}

/**
 * Incremental reconcile for the cron job: re-read last 24h of updates.
 */
export async function incrementalSync(): Promise<SyncResult[]> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const results: SyncResult[] = [];
  results.push(await syncUsers());
  results.push(await syncPipelines());
  results.push(await syncContacts(since));
  results.push(await syncOpportunities());
  results.push(await syncTasks());
  return results;
}
