import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { acknowledgeAlert, resolveAlert } from "./actions";

export const dynamic = "force-dynamic";

export default async function AlertsPage() {
  const rows = await db
    .select({
      id: schema.alerts.id,
      type: schema.alerts.type,
      entityId: schema.alerts.entityId,
      entityType: schema.alerts.entityType,
      severity: schema.alerts.severity,
      message: schema.alerts.message,
      status: schema.alerts.status,
      ownerName: schema.ghlUsers.name,
      createdAt: schema.alerts.createdAt,
    })
    .from(schema.alerts)
    .leftJoin(schema.ghlUsers, eq(schema.alerts.ownerId, schema.ghlUsers.id))
    .orderBy(desc(schema.alerts.createdAt))
    .limit(200);

  const open = rows.filter((r) => r.status === "open" || r.status === "acknowledged");
  const resolved = rows.filter((r) => r.status === "resolved");

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Alert</h1>
        <p className="text-sm text-muted-foreground">
          {open.length} aperti · {resolved.length} risolti
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Aperti</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {open.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">Nessun alert aperto.</p>
          ) : (
            <ul className="divide-y divide-border">
              {open.map((a) => (
                <li key={a.id} className="px-4 py-3 flex items-center justify-between gap-4">
                  <div className="flex flex-col">
                    <div className="flex gap-2 items-center">
                      <Badge variant={a.severity === "critical" ? "destructive" : "warning"}>
                        {a.severity}
                      </Badge>
                      <span className="text-sm font-medium">{a.message}</span>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {a.type} · {a.ownerName ?? "non assegnato"} ·{" "}
                      {a.createdAt ? new Date(a.createdAt).toLocaleString("it-IT") : ""}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    {a.status === "open" && (
                      <form action={acknowledgeAlert}>
                        <input type="hidden" name="id" value={a.id} />
                        <Button type="submit" variant="outline" size="sm">
                          Ack
                        </Button>
                      </form>
                    )}
                    <form action={resolveAlert}>
                      <input type="hidden" name="id" value={a.id} />
                      <Button type="submit" variant="ghost" size="sm">
                        Risolvi
                      </Button>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
