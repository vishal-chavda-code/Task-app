import { useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Crosshair, Download, Loader2, Maximize2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  GanttChart,
  type GanttChartHandle,
  type ViewMode,
} from "@/components/GanttChart";
import { ItemDrawer } from "@/components/ItemDrawer";
import { toast } from "@/components/ui/use-toast";
import { useProjects } from "@/hooks/useProjects";
import * as api from "@/api/client";
import type { ItemStatus } from "@/types";

const STATUS_OPTIONS: { value: ItemStatus | "all"; label: string }[] = [
  { value: "all", label: "All statuses" },
  { value: "open", label: "Open" },
  { value: "in_progress", label: "In progress" },
  { value: "blocked", label: "Blocked" },
  { value: "done", label: "Done" },
];

export function GanttPage() {
  const [viewMode, setViewMode] = useState<ViewMode>("Month");
  const [projectFilter, setProjectFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<ItemStatus | "all">("all");
  const [hideCompleted, setHideCompleted] = useState(false);
  const [search, setSearch] = useState("");
  const [drawerItemId, setDrawerItemId] = useState<number | null>(null);
  const [snapshotting, setSnapshotting] = useState(false);
  const chartRef = useRef<GanttChartHandle>(null);

  const { data: projects = [] } = useProjects();
  const { data, isLoading } = useQuery({
    queryKey: ["gantt", "data"],
    queryFn: api.getGanttData,
  });

  const allTasks = data?.tasks ?? [];

  const tasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allTasks.filter((t) => {
      if (projectFilter === "none" && t._project_id !== null) return false;
      if (
        projectFilter !== "all" &&
        projectFilter !== "none" &&
        String(t._project_id) !== projectFilter
      )
        return false;
      if (statusFilter !== "all" && t._status !== statusFilter) return false;
      if (hideCompleted && t._status === "done") return false;
      if (q && !t.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allTasks, projectFilter, statusFilter, hideCompleted, search]);

  const snapshot = async () => {
    setSnapshotting(true);
    try {
      const res = await api.snapshotGantt();
      toast({
        title: `Snapshot saved (${res.count} tasks)`,
        description: `${res.csv_path}\n${res.json_path}`,
      });
    } catch (err) {
      toast({
        title: "Snapshot failed",
        description: String((err as Error).message ?? err),
        variant: "destructive",
      });
    } finally {
      setSnapshotting(false);
    }
  };

  return (
    <div className="flex h-full flex-col">
      {/* Page header */}
      <div className="flex flex-wrap items-end justify-between gap-3 border-b px-6 py-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Gantt</h1>
          <p className="text-sm text-muted-foreground">
            {tasks.length} of {allTasks.length} scheduled item
            {allTasks.length !== 1 ? "s" : ""}
            {projectFilter !== "all" && " · filtered"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              placeholder="Search…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 w-44 pl-7"
            />
          </div>

          {/* Project filter */}
          <Select value={projectFilter} onValueChange={setProjectFilter}>
            <SelectTrigger className="h-9 w-40">
              <SelectValue placeholder="All projects" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All projects</SelectItem>
              <SelectItem value="none">No project</SelectItem>
              {projects
                .filter((p) => !p.archived)
                .map((p) => (
                  <SelectItem key={p.id} value={String(p.id)}>
                    <span className="flex items-center gap-2">
                      <span
                        className="inline-block h-2 w-2 rounded-full"
                        style={{ backgroundColor: p.color }}
                      />
                      {p.name}
                    </span>
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>

          {/* Status filter */}
          <Select
            value={statusFilter}
            onValueChange={(v) => setStatusFilter(v as ItemStatus | "all")}
          >
            <SelectTrigger className="h-9 w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUS_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Hide completed toggle */}
          <Button
            variant={hideCompleted ? "default" : "outline"}
            size="sm"
            className="h-9"
            onClick={() => setHideCompleted((v) => !v)}
            title="Hide tasks with status = done"
          >
            {hideCompleted ? "Show done" : "Hide done"}
          </Button>

          <div className="mx-1 h-6 w-px bg-border" />

          {/* View mode */}
          <Select value={viewMode} onValueChange={(v) => setViewMode(v as ViewMode)}>
            <SelectTrigger className="h-9 w-28">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Day">Day</SelectItem>
              <SelectItem value="Week">Week</SelectItem>
              <SelectItem value="Month">Month</SelectItem>
              <SelectItem value="Quarter">Quarter</SelectItem>
            </SelectContent>
          </Select>

          {/* Today / Fit */}
          <Button
            variant="outline"
            size="sm"
            className="h-9"
            onClick={() => chartRef.current?.scrollToToday()}
            title="Scroll to today"
          >
            <Crosshair className="mr-1 h-4 w-4" />
            Today
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-9"
            onClick={() => chartRef.current?.scrollToStart()}
            title="Scroll to project start"
          >
            <Maximize2 className="mr-1 h-4 w-4" />
            Fit
          </Button>

          <div className="mx-1 h-6 w-px bg-border" />

          <Button
            variant="outline"
            size="sm"
            className="h-9"
            onClick={snapshot}
            disabled={snapshotting || allTasks.length === 0}
          >
            {snapshotting ? (
              <Loader2 className="mr-1 h-4 w-4 animate-spin" />
            ) : (
              <Download className="mr-1 h-4 w-4" />
            )}
            Snapshot
          </Button>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 border-b bg-muted/20 px-6 py-2 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-slate-400" /> Open
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-blue-500" /> In progress
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-rose-500" /> Blocked
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-emerald-500" /> Done
        </span>
        <span className="mx-2 h-3 w-px bg-border" />
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-3 w-3 rotate-45 bg-foreground/60" />
          Milestone (same start &amp; due)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-3 w-0.5 bg-rose-500" />
          Today
        </span>
      </div>

      {/* Chart area */}
      <div className="min-h-0 flex-1 p-4">
        {isLoading && <div className="text-sm text-muted-foreground">Loading…</div>}

        {!isLoading && allTasks.length === 0 && (
          <div className="flex h-full items-center justify-center rounded-md border border-dashed p-12 text-center text-sm text-muted-foreground">
            No scheduled items. Add a <strong className="mx-1">start</strong> and{" "}
            <strong className="mx-1">due</strong> date to any item to see it here.
          </div>
        )}

        {!isLoading && allTasks.length > 0 && tasks.length === 0 && (
          <div className="flex h-full items-center justify-center rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">
            No items match the current filters.
          </div>
        )}

        {tasks.length > 0 && (
          <GanttChart
            ref={chartRef}
            tasks={tasks}
            viewMode={viewMode}
            onTaskClick={setDrawerItemId}
          />
        )}
      </div>

      <ItemDrawer itemId={drawerItemId} onClose={() => setDrawerItemId(null)} />
    </div>
  );
}
