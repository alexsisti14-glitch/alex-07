import { NextRequest } from "next/server";
import { getUtilization, toCsv } from "@/lib/reports/utilization";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const windowDays = Number.parseInt(url.searchParams.get("window") ?? "30", 10) || 30;
  const rows = await getUtilization(windowDays);
  const csv = toCsv(rows);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="utilization-${windowDays}d.csv"`,
    },
  });
}
