import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { findStagnantOpportunities } from "@/lib/rules/stagnation";
import { daysBetween, formatCurrency } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function OpportunitiesPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string }>;
}) {
  const { filter } = await searchParams;
  const showStagnantOnly = filter === "stagnant";

  const stagnant = await findStagnantOpportunities();
  const stagnantIds = new Set(stagnant.map((s) => s.opportunityId));

  const rows = await db
    .select({
      id: schema.ghlOpportunities.id,
      name: schema.ghlOpportunities.name,
      status: schema.ghlOpportunities.status,
      stageId: schema.ghlOpportunities.stageId,
      stageName: schema.ghlStages.name,
      pipelineId: schema.ghlOpportunities.pipelineId,
      pipelineName: schema.ghlPipelines.name,
      stageEnteredAt: schema.ghlOpportunities.stageEnteredAt,
      assignedTo: schema.ghlOpportunities.assignedTo,
      monetaryValue: schema.ghlOpportunities.monetaryValue,
      contactId: schema.ghlOpportunities.contactId,
      ownerName: schema.ghlUsers.name,
    })
    .from(schema.ghlOpportunities)
    .leftJoin(schema.ghlStages, eq(schema.ghlOpportunities.stageId, schema.ghlStages.id))
    .leftJoin(schema.ghlPipelines, eq(schema.ghlOpportunities.pipelineId, schema.ghlPipelines.id))
    .leftJoin(schema.ghlUsers, eq(schema.ghlOpportunities.assignedTo, schema.ghlUsers.id))
    .where(eq(schema.ghlOpportunities.status, "open"))
    .orderBy(desc(schema.ghlOpportunities.stageEnteredAt))
    .limit(200);

  const filtered = showStagnantOnly ? rows.filter((r) => stagnantIds.has(r.id)) : rows;
  const now = new Date();

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Opportunità</h1>
          <p className="text-sm text-muted-foreground">
            {filtered.length} deal · {stagnant.length} stagnanti
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/opportunities"
            className={`text-sm px-3 py-1.5 rounded border ${!showStagnantOnly ? "bg-muted" : "border-border"}`}
          >
            Tutti
          </Link>
          <Link
            href="/opportunities?filter=stagnant"
            className={`text-sm px-3 py-1.5 rounded border ${showStagnantOnly ? "bg-muted" : "border-border"}`}
          >
            Solo stagnanti
          </Link>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Pipeline aperta</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="text-left bg-muted/50">
              <tr>
                <th className="px-4 py-2 font-medium">Deal</th>
                <th className="px-4 py-2 font-medium">Pipeline / Stage</th>
                <th className="px-4 py-2 font-medium">Giorni in stage</th>
                <th className="px-4 py-2 font-medium">Valore</th>
                <th className="px-4 py-2 font-medium">Owner</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => {
                const days = r.stageEnteredAt ? daysBetween(r.stageEnteredAt, now) : null;
                const isStagnant = stagnantIds.has(r.id);
                return (
                  <tr key={r.id} className="border-t border-border hover:bg-muted/40">
                    <td className="px-4 py-2">
                      {r.contactId ? (
                        <Link href={`/clients/${r.contactId}`} className="font-medium hover:underline">
                          {r.name ?? r.id}
                        </Link>
                      ) : (
                        r.name ?? r.id
                      )}
                    </td>
                    <td className="px-4 py-2 text-muted-foreground">
                      {r.pipelineName ?? r.pipelineId} · {r.stageName ?? r.stageId}
                    </td>
                    <td className="px-4 py-2">
                      {days !== null && (
                        <Badge variant={isStagnant ? "destructive" : days > 7 ? "warning" : "default"}>
                          {days}g
                        </Badge>
                      )}
                    </td>
                    <td className="px-4 py-2">
                      {r.monetaryValue ? formatCurrency(Number(r.monetaryValue)) : "—"}
                    </td>
                    <td className="px-4 py-2 text-muted-foreground">{r.ownerName ?? "—"}</td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                    Nessun deal.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
