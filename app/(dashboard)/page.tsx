import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getTeamWorkload } from "@/lib/rules/assignment";
import { findStagnantOpportunities } from "@/lib/rules/stagnation";
import { formatCurrency } from "@/lib/utils";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function OverviewPage() {
  const [workload, stagnant, openAlerts, openDealsAgg] = await Promise.all([
    getTeamWorkload(),
    findStagnantOpportunities(),
    db
      .select({ count: sql<number>`count(*)` })
      .from(schema.alerts)
      .where(eq(schema.alerts.status, "open")),
    db
      .select({
        total: sql<number>`count(*)`,
        value: sql<number>`coalesce(sum(${schema.ghlOpportunities.monetaryValue}), 0)`,
      })
      .from(schema.ghlOpportunities)
      .where(eq(schema.ghlOpportunities.status, "open")),
  ]);

  const openDeals = Number(openDealsAgg[0]?.total ?? 0);
  const pipelineValue = Number(openDealsAgg[0]?.value ?? 0);
  const alertCount = Number(openAlerts[0]?.count ?? 0);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Overview</h1>
        <p className="text-sm text-muted-foreground">Stato del CRM in tempo reale</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Stat title="Deal aperti" value={openDeals.toString()} />
        <Stat title="Pipeline attiva" value={formatCurrency(pipelineValue)} />
        <Stat
          title="Opportunità stagnanti"
          value={stagnant.length.toString()}
          tone={stagnant.length > 0 ? "warning" : "default"}
        />
        <Stat
          title="Alert aperti"
          value={alertCount.toString()}
          tone={alertCount > 0 ? "destructive" : "default"}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Carico team</CardTitle>
            <CardDescription>Saturazione per persona</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {workload.length === 0 && (
              <p className="text-sm text-muted-foreground">
                Nessun utente sincronizzato. <Link className="underline" href="/setup">Esegui il setup</Link>.
              </p>
            )}
            {workload.map((w) => (
              <div key={w.userId} className="flex items-center justify-between text-sm">
                <div className="flex flex-col">
                  <span className="font-medium">{w.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {w.openTasks}/{w.capacityTasks} task · {w.openDeals}/{w.capacityDeals} deal
                  </span>
                </div>
                <SaturationBar value={w.saturation} />
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Opportunità stagnanti</CardTitle>
            <CardDescription>Deal fermi oltre soglia</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {stagnant.length === 0 && <p className="text-sm text-muted-foreground">Tutto in movimento.</p>}
            {stagnant.slice(0, 6).map((s) => (
              <Link
                key={s.opportunityId}
                href={`/opportunities`}
                className="flex items-center justify-between text-sm hover:bg-muted px-2 py-1 rounded"
              >
                <span className="truncate">{s.name ?? s.opportunityId}</span>
                <Badge variant={s.daysInStage >= s.thresholdDays * 2 ? "destructive" : "warning"}>
                  {s.daysInStage}g in {s.stageName}
                </Badge>
              </Link>
            ))}
            {stagnant.length > 6 && (
              <Link href="/alerts" className="text-xs text-muted-foreground underline">
                +{stagnant.length - 6} altri
              </Link>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Stat({ title, value, tone = "default" }: { title: string; value: string; tone?: "default" | "warning" | "destructive" }) {
  const toneClass =
    tone === "warning" ? "text-warning" : tone === "destructive" ? "text-destructive" : "";
  return (
    <Card>
      <CardContent className="py-4">
        <p className="text-xs text-muted-foreground">{title}</p>
        <p className={`text-2xl font-semibold ${toneClass}`}>{value}</p>
      </CardContent>
    </Card>
  );
}

function SaturationBar({ value }: { value: number }) {
  const pct = Math.min(100, Math.round(value * 100));
  const color = value >= 1 ? "bg-destructive" : value >= 0.75 ? "bg-warning" : "bg-success";
  return (
    <div className="w-32 h-2 bg-muted rounded overflow-hidden">
      <div className={`${color} h-full`} style={{ width: `${pct}%` }} />
    </div>
  );
}
