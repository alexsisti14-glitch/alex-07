"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";

export async function acknowledgeAlert(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  await db
    .update(schema.alerts)
    .set({ status: "acknowledged", acknowledgedAt: new Date() })
    .where(eq(schema.alerts.id, id));
  revalidatePath("/alerts");
}

export async function resolveAlert(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  await db.update(schema.alerts).set({ status: "resolved" }).where(eq(schema.alerts.id, id));
  revalidatePath("/alerts");
}
