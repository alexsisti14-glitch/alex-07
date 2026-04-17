import { ghl, locationId } from "./client";
import type { GhlTask, Paginated } from "./types";

/**
 * Search tasks for the location. GHL exposes tasks primarily nested under a contact
 * (`/contacts/{contactId}/tasks`) — for sync we iterate contacts, but for filtered
 * views the `/contacts/tasks/search` endpoint accepts locationId.
 */
export async function* searchTasks(params: {
  assignedTo?: string[];
  completed?: boolean;
  pageSize?: number;
} = {}): AsyncGenerator<GhlTask[]> {
  const pageSize = params.pageSize ?? 100;
  let page = 1;

  while (true) {
    const res = await ghl.post<Paginated<GhlTask>>("/contacts/tasks/search", {
      locationId: locationId(),
      limit: pageSize,
      page,
      ...(params.assignedTo ? { assignedTo: params.assignedTo } : {}),
      ...(params.completed !== undefined ? { completed: params.completed } : {}),
    });

    const batch = res.tasks ?? res.items ?? [];
    if (batch.length === 0) return;
    yield batch;
    if (batch.length < pageSize) return;
    page += 1;
  }
}

export async function updateTask(contactId: string, taskId: string, patch: Partial<GhlTask>) {
  return ghl.put(`/contacts/${contactId}/tasks/${taskId}`, patch);
}

export async function completeTask(contactId: string, taskId: string) {
  return ghl.put(`/contacts/${contactId}/tasks/${taskId}`, { completed: true });
}
