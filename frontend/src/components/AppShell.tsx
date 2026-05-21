import { NavLink, Outlet, useLocation } from "react-router-dom";
import { Inbox, ListChecks, FolderKanban, GanttChartSquare, MessageSquare } from "lucide-react";
import { useHealth } from "@/hooks/useHealth";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/", label: "Inbox", icon: Inbox, end: true },
  { to: "/all", label: "All", icon: ListChecks },
  { to: "/projects", label: "Projects", icon: FolderKanban },
  { to: "/gantt", label: "Gantt", icon: GanttChartSquare },
  { to: "/chat", label: "Assistant", icon: MessageSquare },
];

export function AppShell() {
  const { data: health } = useHealth();
  const aiOff = health && health.ai_status !== "enabled";
  const location = useLocation();
  const isFullBleed = location.pathname.startsWith("/gantt");

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-muted/30">
      <aside className="w-56 shrink-0 border-r bg-background flex flex-col">
        <div className="px-4 py-5 border-b">
          <div className="font-semibold text-base">Second Brain</div>
          <div className="text-xs text-muted-foreground">work tasks · notes · ideas</div>
        </div>
        <nav className="flex-1 p-2 space-y-1">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors",
                  isActive
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                )
              }
            >
              <Icon className="h-4 w-4" />
              {label}
            </NavLink>
          ))}
        </nav>
        {aiOff && (
          <div className="m-2 rounded-md border border-amber-400 bg-amber-50 p-2 text-[11px] text-amber-900">
            AI off — items aren't being classified. Set LLM_API_KEY / LLM_BASE_URL / LLM_MODEL in <code>.env</code>.
          </div>
        )}
      </aside>
      <main className="flex-1 overflow-hidden">
        {isFullBleed ? (
          <Outlet />
        ) : (
          <div className="h-full overflow-y-auto">
            <div className="mx-auto max-w-5xl px-6 py-6">
              <Outlet />
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
