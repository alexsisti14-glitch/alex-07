import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { isAuthorizedCron } from "@/lib/auth/cron";
import { db, schema } from "@/lib/db";
import {
  createOverdueTaskAlerts,
  createStagnationAlerts,
  findStagnantOpportunities,
} from "@/lib/rules/stagnation";
import { sendAlertEmail } from "@/lib/notifications/email";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  if (!isAuthorizedCron(req)) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const stagnant = await findStagnantOpportunities();
  const newAlerts = await createStagnationAlerts(stagnant);
  const overdueAlerts = await createOverdueTaskAlerts();

  let emailsSent = 0;
  const managerEmail = process.env.ALERT_MANAGER_EMAIL;

  for (const { id, item } of newAlerts) {
    // Notify owner (if we know their email)
    if (item.ownerId) {
      const [owner] = await db
        .select()
        .from(schema.ghlUsers)
        .where(eq(schema.ghlUsers.id, item.ownerId))
        .limit(1);
      if (owner?.email) {
        await sendAlertEmail({
          to: owner.email,
          subject: `[Alert] Deal fermo: ${item.name ?? item.opportunityId}`,
          html: `<p>Il deal <strong>${item.name ?? item.opportunityId}</strong> è fermo nello stage "<em>${item.stageName ?? item.stageId}</em>" da ${item.daysInStage} giorni (soglia: ${item.thresholdDays}).</p>`,
        });
        emailsSent++;
      }
    }

    // Critical alerts also go to the manager
    if (managerEmail && item.daysInStage >= item.thresholdDays * 2) {
      await sendAlertEmail({
        to: managerEmail,
        subject: `[Critical] Deal fermo ${item.daysInStage}g: ${item.name ?? item.opportunityId}`,
        html: `<p>Deal critico: <strong>${item.name ?? item.opportunityId}</strong> in "${item.stageName}" da ${item.daysInStage} giorni.</p>`,
      });
      emailsSent++;
    }

    await db.update(schema.alerts).set({ notifiedAt: new Date() }).where(eq(schema.alerts.id, id));
  }

  return NextResponse.json({
    ok: true,
    stagnantCount: stagnant.length,
    newAlerts: newAlerts.length,
    overdueAlerts: overdueAlerts.length,
    emailsSent,
  });
}
