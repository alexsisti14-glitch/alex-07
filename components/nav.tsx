import Link from "next/link";
import { Gauge, Users, Kanban, CheckSquare, BarChart3, Bell, Settings } from "lucide-react";
import { cn } from "@/lib/utils";

const items = [
  { href: "/", label: "Overview", icon: Gauge },
  { href: "/clients", label: "Clienti", icon: Users },
  { href: "/opportunities", label: "Opportunità", icon: Kanban },
  { href: "/tasks", label: "Task", icon: CheckSquare },
  { href: "/reports/utilization", label: "Report", icon: BarChart3 },
  { href: "/alerts", label: "Alert", icon: Bell },
  { href: "/setup", label: "Setup", icon: Settings },
];

export function Sidebar({ active }: { active?: string }) {
  return (
    <aside className="w-56 border-r border-border bg-muted/40 p-4 flex flex-col gap-1">
      <div className="font-semibold text-sm px-2 py-3">alex-07</div>
      {items.map((item) => {
        const Icon = item.icon;
        const isActive = active === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex items-center gap-2 rounded-md px-2 py-1.5 text-sm",
              isActive ? "bg-background shadow-sm" : "hover:bg-background/60 text-muted-foreground",
            )}
          >
            <Icon className="h-4 w-4" />
            {item.label}
          </Link>
        );
      })}
    </aside>
  );
}
