import { ghl, locationId } from "./client";
import type { GhlContact, Paginated } from "./types";

/**
 * List contacts for the configured location, iterating all pages.
 * Yields batches so callers can upsert incrementally without buffering everything in memory.
 */
export async function* listContacts(params: {
  updatedAfter?: Date;
  pageSize?: number;
} = {}): AsyncGenerator<GhlContact[]> {
  const pageSize = params.pageSize ?? 100;
  let startAfterId: string | undefined;
  let startAfter: string | undefined;

  while (true) {
    const page = await ghl.get<Paginated<GhlContact>>("/contacts/", {
      locationId: locationId(),
      limit: pageSize,
      ...(startAfterId ? { startAfterId } : {}),
      ...(startAfter ? { startAfter } : {}),
      ...(params.updatedAfter ? { query: `dateUpdated>${params.updatedAfter.toISOString()}` } : {}),
    });

    const batch = page.contacts ?? page.items ?? [];
    if (batch.length === 0) return;
    yield batch;

    startAfterId = page.meta?.startAfterId;
    startAfter = page.meta?.startAfter;
    if (!startAfterId && !startAfter) return;
    if (batch.length < pageSize) return;
  }
}

export async function getContact(id: string): Promise<GhlContact> {
  const res = await ghl.get<{ contact: GhlContact }>(`/contacts/${id}`);
  return res.contact;
}
