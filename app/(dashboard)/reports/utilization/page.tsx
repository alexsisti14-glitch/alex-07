import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { getUtilization } from "@/lib/reports/utilization";
import { UtilizationChart } from "./chart";
import { formatCurrency } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function UtilizationPage({
  searchParams,
}: {
  searchParams: Promise<{ window?: string }>;
}) {
  const { window } = await searchParams;
  const days = Number.parseInt(window ?? "30", 10) || 30;
  const rows = await getUtilization(days);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Utilizzo risorse</h1>
          <p className="text-sm text-muted-foreground">Ultimi {days} giorni · {rows.length} utenti</p>
        </div>
        <div className="flex gap-2">
          {[7, 30, 90].map((d) => (
            <Link
              key={d}
              href={`/reports/utilization?window=${d}`}
              className={`text-sm px-3 py-1.5 rounded border ${
                d === days ? "bg-muted" : "border-border"
              }`}
            >
              {d}g
            </Link>
          ))}
          <a
            href={`/api/reports/utilization.csv?window=${days}`}
            className="text-sm px-3 py-1.5 rounded border border-border"
          >
            Export CSV
          </a>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Carico per persona</CardTitle>
          <CardDescription>Task completati vs scaduti</CardDescription>
        </CardHeader>
        <CardContent>
          <UtilizationChart data={rows} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Dettaglio</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left">
              <tr>
                <th className="px-4 py-2 font-medium">Utente</th>
                <th className="px-4 py-2 font-medium">Task completati</th>
                <th className="px-4 py-2 font-medium">Task scaduti</th>
                <th className="px-4 py-2 font-medium">Deal vinti</th>
                <th className="px-4 py-2 font-medium">Deal persi</th>
                <th className="px-4 py-2 font-medium">Pipeline aperta</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.userId} className="border-t border-border">
                  <td className="px-4 py-2">{r.name}</td>
                  <td className="px-4 py-2">{r.tasksCompleted}</td>
                  <td className="px-4 py-2">
                    <span className={r.tasksOverdue > 0 ? "text-destructive" : ""}>
                      {r.tasksOverdue}
                    </span>
                  </td>
                  <td className="px-4 py-2">{r.dealsWon}</td>
                  <td className="px-4 py-2">{r.dealsLost}</td>
                  <td className="px-4 py-2">{formatCurrency(r.openPipelineValue)}</td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                    Nessun dato disponibile.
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
