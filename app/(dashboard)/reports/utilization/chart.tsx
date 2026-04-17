"use client";

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { UtilizationRow } from "@/lib/reports/utilization";

export function UtilizationChart({ data }: { data: UtilizationRow[] }) {
  if (data.length === 0) {
    return <p className="text-sm text-muted-foreground">Nessun dato.</p>;
  }
  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="name" fontSize={12} />
        <YAxis fontSize={12} />
        <Tooltip />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="tasksCompleted" name="Completati" fill="#22c55e" radius={[4, 4, 0, 0]} />
        <Bar dataKey="tasksOverdue" name="Scaduti" fill="#ef4444" radius={[4, 4, 0, 0]} />
        <Bar dataKey="dealsWon" name="Deal vinti" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
