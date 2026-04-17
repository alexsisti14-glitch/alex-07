import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { runBootstrap, saveStagnationRule, saveCapacity } from "./actions";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  const [syncRows, pipelines, stagnationRules, users, capacities] = await Promise.all([
    db.select().from(schema.syncState),
    db.select().from(schema.ghlPipelines),
    db.select().from(schema.stagnationRules),
    db.select().from(schema.ghlUsers).where(eq(schema.ghlUsers.active, true)),
    db.select().from(schema.userCapacity),
  ]);

  const stages = await db.select().from(schema.ghlStages);
  const stagesByPipeline = new Map<string, typeof stages>();
  for (const s of stages) {
    if (!stagesByPipeline.has(s.pipelineId)) stagesByPipeline.set(s.pipelineId, []);
    stagesByPipeline.get(s.pipelineId)!.push(s);
  }

  const capById = new Map(capacities.map((c) => [c.userId, c]));

  return (
    <div className="flex flex-col gap-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold">Setup</h1>
        <p className="text-sm text-muted-foreground">
          Configura sincronizzazione GHL, soglie stagnazione e capacità del team.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>1. Sincronizzazione iniziale</CardTitle>
          <CardDescription>
            Verifica le env vars <code>GHL_PIT</code> e <code>GHL_LOCATION_ID</code>, poi esegui il bootstrap.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-sm">
            {["users", "pipelines", "contacts", "opportunities", "tasks"].map((e) => {
              const row = syncRows.find((r) => r.entity === e);
              return (
                <div key={e} className="border border-border rounded p-2">
                  <div className="font-medium capitalize">{e}</div>
                  <div className="text-xs text-muted-foreground">
                    {row?.lastSyncedAt
                      ? new Date(row.lastSyncedAt).toLocaleString("it-IT")
                      : "mai"}
                  </div>
                  {row?.lastResult?.error ? (
                    <Badge variant="destructive">errore</Badge>
                  ) : row?.lastSyncedAt ? (
                    <Badge variant="success">ok</Badge>
                  ) : (
                    <Badge>in attesa</Badge>
                  )}
                </div>
              );
            })}
          </div>
          <form action={runBootstrap}>
            <Button type="submit">Esegui bootstrap</Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>2. Soglie stagnazione</CardTitle>
          <CardDescription>
            Giorni massimi prima che un deal aperto venga flaggato come stagnante (per pipeline o per stage).
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {pipelines.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Esegui prima il bootstrap per vedere le pipeline.
            </p>
          )}
          {pipelines.map((p) => (
            <div key={p.id} className="border border-border rounded p-3 flex flex-col gap-2">
              <div className="font-medium">{p.name}</div>
              <form action={saveStagnationRule} className="flex gap-2 items-center text-sm">
                <input type="hidden" name="pipelineId" value={p.id} />
                <span className="text-muted-foreground">Default pipeline:</span>
                <input
                  name="thresholdDays"
                  type="number"
                  min={1}
                  defaultValue={
                    stagnationRules.find((r) => r.pipelineId === p.id && !r.stageId)?.thresholdDays ?? 14
                  }
                  className="w-20 border border-border rounded px-2 py-1 bg-background"
                />
                <span className="text-muted-foreground">giorni</span>
                <Button type="submit" size="sm" variant="outline">
                  Salva
                </Button>
              </form>
              {(stagesByPipeline.get(p.id) ?? []).map((s) => (
                <form
                  key={s.id}
                  action={saveStagnationRule}
                  className="flex gap-2 items-center text-sm pl-4"
                >
                  <input type="hidden" name="pipelineId" value={p.id} />
                  <input type="hidden" name="stageId" value={s.id} />
                  <span className="w-48 truncate text-muted-foreground">{s.name}</span>
                  <input
                    name="thresholdDays"
                    type="number"
                    min={0}
                    placeholder="eredita"
                    defaultValue={
                      stagnationRules.find((r) => r.pipelineId === p.id && r.stageId === s.id)
                        ?.thresholdDays ?? ""
                    }
                    className="w-20 border border-border rounded px-2 py-1 bg-background"
                  />
                  <Button type="submit" size="sm" variant="ghost">
                    Salva
                  </Button>
                </form>
              ))}
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>3. Capacità team</CardTitle>
          <CardDescription>Limiti massimi di task/deal attivi per ogni membro.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="text-left bg-muted/50">
              <tr>
                <th className="px-4 py-2 font-medium">Utente</th>
                <th className="px-4 py-2 font-medium">Max task</th>
                <th className="px-4 py-2 font-medium">Max deal</th>
                <th className="px-4 py-2 font-medium">SLA (h)</th>
                <th className="px-4 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const cap = capById.get(u.id);
                return (
                  <tr key={u.id} className="border-t border-border">
                    <td className="px-4 py-2">{u.name}</td>
                    <td colSpan={4} className="px-4 py-2">
                      <form action={saveCapacity} className="flex gap-2 items-center">
                        <input type="hidden" name="userId" value={u.id} />
                        <input
                          name="maxActiveTasks"
                          type="number"
                          defaultValue={cap?.maxActiveTasks ?? 10}
                          className="w-20 border border-border rounded px-2 py-1 bg-background"
                          title="Max task"
                        />
                        <input
                          name="maxActiveDeals"
                          type="number"
                          defaultValue={cap?.maxActiveDeals ?? 20}
                          className="w-20 border border-border rounded px-2 py-1 bg-background"
                          title="Max deal"
                        />
                        <input
                          name="slaHours"
                          type="number"
                          defaultValue={cap?.slaHours ?? 24}
                          className="w-20 border border-border rounded px-2 py-1 bg-background"
                          title="SLA (ore)"
                        />
                        <Button type="submit" size="sm" variant="outline">
                          Salva
                        </Button>
                      </form>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
