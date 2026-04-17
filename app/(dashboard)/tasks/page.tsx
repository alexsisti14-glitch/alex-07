import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getTeamWorkload } from "@/lib/rules/assignment";
import {
  autoAssignUnassigned,
  applyRebalance,
  completeTaskAction,
  reassignTask,
} from "./actions";

export const dynamic = "force-dynamic";

const UNASSIGNED = "__unassigned__";

export default async function TasksPage() {
  const [tasks, users, workload] = await Promise.all([
    db
      .select({
        id: schema.ghlTasks.id,
        title: schema.ghlTasks.title,
        dueDate: schema.ghlTasks.dueDate,
        completed: schema.ghlTasks.completed,
        contactId: schema.ghlTasks.contactId,
        assignedTo: schema.ghlTasks.assignedTo,
      })
      .from(schema.ghlTasks)
      .where(eq(schema.ghlTasks.completed, false))
      .orderBy(asc(schema.ghlTasks.dueDate)),
    db.select().from(schema.ghlUsers).where(eq(schema.ghlUsers.active, true)),
    getTeamWorkload(),
  ]);

  const columns = new Map<string, typeof tasks>();
  columns.set(UNASSIGNED, []);
  for (const u of users) columns.set(u.id, []);
  for (const t of tasks) {
    const key = t.assignedTo ?? UNASSIGNED;
    if (!columns.has(key)) columns.set(key, []);
    columns.get(key)!.push(t);
  }

  const now = new Date();

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Task board</h1>
          <p className="text-sm text-muted-foreground">
            {tasks.length} aperti · {(columns.get(UNASSIGNED) ?? []).length} non assegnati
          </p>
        </div>
        <div className="flex gap-2">
          <form action={autoAssignUnassigned}>
            <Button type="submit" variant="outline" size="sm">
              Auto-assegna non assegnati
            </Button>
          </form>
          <form action={applyRebalance}>
            <Button type="submit" variant="outline" size="sm">
              Rebalance
            </Button>
          </form>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
        <TaskColumn
          title="Non assegnati"
          count={(columns.get(UNASSIGNED) ?? []).length}
          capacity={null}
        >
          {(columns.get(UNASSIGNED) ?? []).map((t) => (
            <TaskCard key={t.id} task={t} users={users} now={now} />
          ))}
        </TaskColumn>
        {users.map((u) => {
          const w = workload.find((x) => x.userId === u.id);
          return (
            <TaskColumn
              key={u.id}
              title={u.name}
              count={(columns.get(u.id) ?? []).length}
              capacity={w ? `${w.openTasks}/${w.capacityTasks}` : null}
              saturated={w ? w.saturation >= 1 : false}
            >
              {(columns.get(u.id) ?? []).map((t) => (
                <TaskCard key={t.id} task={t} users={users} now={now} />
              ))}
            </TaskColumn>
          );
        })}
      </div>
    </div>
  );
}

function TaskColumn({
  title,
  count,
  capacity,
  saturated,
  children,
}: {
  title: string;
  count: number;
  capacity: string | null;
  saturated?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Card className={saturated ? "border-destructive" : ""}>
      <CardHeader className="p-3">
        <CardTitle className="text-sm flex items-center justify-between">
          <span className="truncate">{title}</span>
          <span className="text-xs text-muted-foreground">
            {count}
            {capacity ? ` · ${capacity}` : ""}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="p-2 flex flex-col gap-2 max-h-[70vh] overflow-auto">{children}</CardContent>
    </Card>
  );
}

function TaskCard({
  task,
  users,
  now,
}: {
  task: { id: string; title: string; dueDate: Date | null; contactId: string | null; assignedTo: string | null };
  users: Array<{ id: string; name: string }>;
  now: Date;
}) {
  const overdue = task.dueDate && new Date(task.dueDate) < now;
  return (
    <div className="rounded-md border border-border p-2 text-sm flex flex-col gap-1.5 bg-background">
      <div className="flex items-start justify-between gap-2">
        <span className="font-medium leading-snug">
          {task.contactId ? (
            <Link href={`/clients/${task.contactId}`} className="hover:underline">
              {task.title}
            </Link>
          ) : (
            task.title
          )}
        </span>
        {overdue && <Badge variant="destructive">Scaduto</Badge>}
      </div>
      <span className="text-xs text-muted-foreground">
        {task.dueDate ? new Date(task.dueDate).toLocaleDateString("it-IT") : "Senza scadenza"}
      </span>
      <div className="flex gap-1 items-center">
        <form action={reassignTask} className="flex gap-1 items-center flex-1">
          <input type="hidden" name="taskId" value={task.id} />
          <select
            name="toUserId"
            defaultValue={task.assignedTo ?? ""}
            className="flex-1 text-xs border border-border rounded px-1 py-0.5 bg-background"
          >
            <option value="">— seleziona —</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
          <Button type="submit" variant="outline" size="sm" className="h-7 px-2 text-xs">
            Sposta
          </Button>
        </form>
        <form action={completeTaskAction}>
          <input type="hidden" name="taskId" value={task.id} />
          <Button type="submit" variant="ghost" size="sm" className="h-7 px-2 text-xs">
            ✓
          </Button>
        </form>
      </div>
    </div>
  );
}
