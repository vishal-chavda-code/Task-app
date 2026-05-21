import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { GanttChart } from "@/components/GanttChart";
import { ItemDrawer } from "@/components/ItemDrawer";
import { toast } from "@/components/ui/use-toast";
import { useProjects } from "@/hooks/useProjects";
import * as api from "@/api/client";

type ViewMode = "Day" | "Week" | "Month";

export function GanttPage() {
  const [viewMode, setViewMode] = useState<ViewMode>("Week");
  const [projectFilter, setProjectFilter] = useState<string>("all");
  const [drawerItemId, setDrawerItemId] = useState<number | null>(null);
  const [snapshotting, setSnapshotting] = useState(false);

  const { data: projects = [] } = useProjects();
  const { data, isLoading } = useQuery({
    queryKey: ["gantt", "data"],
    queryFn: api.getGanttData,
  });

  const allTasks = data?.tasks ?? [];

  const tasks =
    projectFilter === "all"
      ? allTasks
      : projectFilter === "none"
        ? allTasks.filter((t) => t._project_id === null)
        : allTasks.filter((t) => String(t._project_id) === projectFilter);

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
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Gantt</h1>
          <p className="text-sm text-muted-foreground">
            {tasks.length} scheduled item{tasks.length !== 1 ? "s" : ""}
            {projectFilter !== "all" ? " in this project" : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* Project filter */}
          <Select value={projectFilter} onValueChange={setProjectFilter}>
            <SelectTrigger className="w-44">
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

          {/* View mode */}
          <Select value={viewMode} onValueChange={(v) => setViewMode(v as ViewMode)}>
            <SelectTrigger className="w-28">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Day">Day</SelectItem>
              <SelectItem value="Week">Week</SelectItem>
              <SelectItem value="Month">Month</SelectItem>
            </SelectContent>
          </Select>

          <Button
            onClick={snapshot}
            disabled={snapshotting || allTasks.length === 0}
            size="sm"
            variant="outline"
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

      {isLoading && <div className="text-sm text-muted-foreground">Loading…</div>}

      {!isLoading && allTasks.length === 0 && (
        <div className="rounded-md border border-dashed p-12 text-center text-sm text-muted-foreground">
          No scheduled items. Add a <strong>start</strong> and <strong>due</strong> date to
          any item to see it here.
        </div>
      )}

      {!isLoading && allTasks.length > 0 && tasks.length === 0 && (
        <div className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">
          No items with dates in this project.
        </div>
      )}

      {tasks.length > 0 && (
        <GanttChart tasks={tasks} viewMode={viewMode} onTaskClick={setDrawerItemId} />
      )}

      <ItemDrawer itemId={drawerItemId} onClose={() => setDrawerItemId(null)} />
    </div>
  );
}
