import { ghl, locationId } from "./client";
import type { GhlUser } from "./types";

export async function listLocationUsers(): Promise<GhlUser[]> {
  const res = await ghl.get<{ users: GhlUser[] }>("/users/", { locationId: locationId() });
  return res.users ?? [];
}
