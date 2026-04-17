import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { computeHealth } from "@/lib/rules/health";
import { daysBetween, formatCurrency } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function ClientDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const [contactRow] = await db
    .select()
    .from(schema.ghlContacts)
    .where(eq(schema.ghlContacts.id, id))
    .limit(1);
  if (!contactRow) notFound();

  const [deals, tasks, owner] = await Promise.all([
    db
      .select({
        id: schema.ghlOpportunities.id,
        name: schema.ghlOpportunities.name,
        stageId: schema.ghlOpportunities.stageId,
        stageName: schema.ghlStages.name,
        status: schema.ghlOpportunities.status,
        monetaryValue: schema.ghlOpportunities.monetaryValue,
        stageEnteredAt: schema.ghlOpportunities.stageEnteredAt,
      })
      .from(schema.ghlOpportunities)
      .leftJoin(schema.ghlStages, eq(schema.ghlOpportunities.stageId, schema.ghlStages.id))
      .where(eq(schema.ghlOpportunities.contactId, id))
      .orderBy(desc(schema.ghlOpportunities.updatedAt)),
    db
      .select()
      .from(schema.ghlTasks)
      .where(eq(schema.ghlTasks.contactId, id))
      .orderBy(desc(schema.ghlTasks.dueDate)),
    contactRow.ownerId
      ? db.select().from(schema.ghlUsers).where(eq(schema.ghlUsers.id, contactRow.ownerId)).limit(1)
      : Promise.resolve([] as Array<typeof schema.ghlUsers.$inferSelect>),
  ]);

  const openDeals = deals.filter((d) => d.status === "open");
  const now = new Date();
  const stagnantCount = openDeals.filter((d) =>
    d.stageEnteredAt ? daysBetween(d.stageEnteredAt, now) > 14 : false,
  ).length;
  const openTasks = tasks.filter((t) => !t.completed);
  const overdueTasks = openTasks.filter((t) => t.dueDate && new Date(t.dueDate) < now);
  const totalPipeline = openDeals.reduce((acc, d) => acc + Number(d.monetaryValue ?? 0), 0);

  const health = computeHealth({
    lastActivityAt: contactRow.lastActivityAt,
    openDeals: openDeals.length,
    stagnantDeals: stagnantCount,
    openTasks: openTasks.length,
    overdueTasks: overdueTasks.length,
  });

  const displayName =
    [contactRow.firstName, contactRow.lastName].filter(Boolean).join(" ") ||
    contactRow.email ||
    contactRow.id;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{displayName}</h1>
          <p className="text-sm text-muted-foreground">
            {contactRow.email ?? "—"} · {contactRow.companyName ?? "nessuna azienda"} ·{" "}
            Owner: {owner[0]?.name ?? "non assegnato"}
          </p>
          {contactRow.tags && contactRow.tags.length > 0 && (
            <div className="flex gap-1 mt-2">
              {contactRow.tags.map((t) => (
                <Badge key={t} variant="outline">
                  {t}
                </Badge>
              ))}
            </div>
          )}
        </div>
        <HealthBadge health={health} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Stat title="Pipeline aperta" value={formatCurrency(totalPipeline)} />
        <Stat title="Deal attivi" value={openDeals.length.toString()} />
        <Stat title="Task aperti" value={`${openTasks.length} (${overdueTasks.length} scaduti)`} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Deal</CardTitle>
          <CardDescription>Tutte le opportunità collegate a questo cliente</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {deals.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">Nessun deal.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-left bg-muted/50">
                <tr>
                  <th className="px-4 py-2 font-medium">Nome</th>
                  <th className="px-4 py-2 font-medium">Stage</th>
                  <th className="px-4 py-2 font-medium">Giorni in stage</th>
                  <th className="px-4 py-2 font-medium">Valore</th>
                  <th className="px-4 py-2 font-medium">Stato</th>
                </tr>
              </thead>
              <tbody>
                {deals.map((d) => {
                  const days = d.stageEnteredAt ? daysBetween(d.stageEnteredAt, now) : null;
                  return (
                    <tr key={d.id} className="border-t border-border">
                      <td className="px-4 py-2">{d.name ?? d.id}</td>
                      <td className="px-4 py-2 text-muted-foreground">{d.stageName ?? d.stageId}</td>
                      <td className="px-4 py-2">
                        {days !== null ? (
                          <Badge variant={days > 14 ? "warning" : "default"}>{days}g</Badge>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-2">
                        {d.monetaryValue ? formatCurrency(Number(d.monetaryValue)) : "—"}
                      </td>
                      <td className="px-4 py-2">
                        <Badge
                          variant={
                            d.status === "won"
                              ? "success"
                              : d.status === "lost"
                                ? "destructive"
                                : "default"
                          }
                        >
                          {d.status}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Task</CardTitle>
          <CardDescription>Aperti e storici</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {tasks.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">Nessun task.</p>
          ) : (
            <ul className="divide-y divide-border">
              {tasks.map((t) => {
                const overdue = !t.completed && t.dueDate && new Date(t.dueDate) < now;
                return (
                  <li key={t.id} className="px-4 py-2 flex items-center justify-between text-sm">
                    <div className="flex flex-col">
                      <span className={t.completed ? "line-through text-muted-foreground" : ""}>
                        {t.title}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {t.dueDate ? `Scadenza ${new Date(t.dueDate).toLocaleDateString("it-IT")}` : "Senza scadenza"}
                      </span>
                    </div>
                    {t.completed ? (
                      <Badge variant="success">Completato</Badge>
                    ) : overdue ? (
                      <Badge variant="destructive">Scaduto</Badge>
                    ) : (
                      <Badge variant="outline">Aperto</Badge>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Stat({ title, value }: { title: string; value: string }) {
  return (
    <Card>
      <CardContent className="py-4">
        <p className="text-xs text-muted-foreground">{title}</p>
        <p className="text-2xl font-semibold">{value}</p>
      </CardContent>
    </Card>
  );
}

function HealthBadge({ health }: { health: ReturnType<typeof computeHealth> }) {
  const variant =
    health.label === "healthy" ? "success" : health.label === "at_risk" ? "warning" : "destructive";
  return (
    <div className="text-right">
      <Badge variant={variant} className="text-sm px-3 py-1">
        Health {health.score}/100
      </Badge>
      {health.reasons.length > 0 && (
        <ul className="text-xs text-muted-foreground mt-2 text-right space-y-0.5">
          {health.reasons.map((r) => (
            <li key={r}>· {r}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
