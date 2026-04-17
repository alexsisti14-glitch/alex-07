import { daysBetween } from "@/lib/utils";

export interface HealthInput {
  lastActivityAt: Date | null;
  openDeals: number;
  stagnantDeals: number;
  openTasks: number;
  overdueTasks: number;
}

export interface HealthScore {
  score: number; // 0-100
  label: "healthy" | "at_risk" | "critical";
  reasons: string[];
}

/**
 * Heuristic health score for a client. Starts at 100 and subtracts points
 * for each negative signal. Transparent on purpose: UI shows the reasons.
 */
export function computeHealth(input: HealthInput): HealthScore {
  let score = 100;
  const reasons: string[] = [];

  const daysSinceActivity = input.lastActivityAt ? daysBetween(input.lastActivityAt) : 999;
  if (daysSinceActivity > 30) {
    score -= 25;
    reasons.push(`Nessuna attività da ${daysSinceActivity} giorni`);
  } else if (daysSinceActivity > 14) {
    score -= 10;
    reasons.push(`Ultima attività ${daysSinceActivity} giorni fa`);
  }

  if (input.stagnantDeals > 0) {
    const penalty = Math.min(30, input.stagnantDeals * 15);
    score -= penalty;
    reasons.push(`${input.stagnantDeals} deal stagnante/i`);
  }

  if (input.overdueTasks > 0) {
    const penalty = Math.min(25, input.overdueTasks * 8);
    score -= penalty;
    reasons.push(`${input.overdueTasks} task scaduto/i`);
  }

  if (input.openDeals === 0 && input.openTasks === 0) {
    score -= 10;
    reasons.push("Nessuna attività aperta");
  }

  score = Math.max(0, Math.min(100, score));

  const label: HealthScore["label"] =
    score >= 70 ? "healthy" : score >= 40 ? "at_risk" : "critical";

  return { score, label, reasons };
}
