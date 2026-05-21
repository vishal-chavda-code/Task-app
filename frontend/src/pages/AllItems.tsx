import { useMemo, useState } from "react";
import { Search, LayoutGrid, List } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ItemCard } from "@/components/ItemCard";
import { ItemDrawer } from "@/components/ItemDrawer";
import { KanbanBoard } from "@/components/KanbanBoard";
import { useItems } from "@/hooks/useItems";
import { useProjects } from "@/hooks/useProjects";
import { ITEM_TYPES } from "@/types";

const ANY = "__any__";

export function AllItems() {
  const [q, setQ] = useState("");
  const [type, setType] = useState<string>(ANY);
  const [status, setStatus] = useState<string>(ANY);
  const [projectId, setProjectId] = useState<string>(ANY);
  const [view, setView] = useState<"list" | "board">("list");
  const [drawerItemId, setDrawerItemId] = useState<number | null>(null);

  const { data: projects = [] } = useProjects();
  const { data: items = [], isLoading } = useItems({
    q: q.trim() || undefined,
    type: type === ANY ? undefined : type,
    // In board view the columns ARE the status — don't filter by status
    status: view === "board" ? undefined : status === ANY ? undefined : status,
    project_id: projectId === ANY ? undefined : Number(projectId),
    limit: 500,
  });

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  // Board excludes archived
  const boardItems = useMemo(() => items.filter((i) => i.status !== "archived"), [items]);

  const switchToBoard = () => {
    setStatus(ANY); // columns replace status filter
    setView("board");
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">All items</h1>
          <p className="text-sm text-muted-foreground">{items.length} item(s)</p>
        </div>
        <div className="flex items-center gap-1 rounded-lg border p-1">
          <Button
            variant={view === "list" ? "secondary" : "ghost"}
            size="sm"
            className="h-7 px-2"
            onClick={() => setView("list")}
          >
            <List className="h-3.5 w-3.5 mr-1" /> List
          </Button>
          <Button
            variant={view === "board" ? "secondary" : "ghost"}
            size="sm"
            className="h-7 px-2"
            onClick={switchToBoard}
          >
            <LayoutGrid className="h-3.5 w-3.5 mr-1" /> Board
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search title or body…"
            className="pl-8"
          />
        </div>
        <Select value={type} onValueChange={setType}>
          <SelectTrigger className="w-36"><SelectValue placeholder="Type" /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>Any type</SelectItem>
            {ITEM_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
          </SelectContent>
        </Select>
        {view === "list" && (
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="w-36"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ANY}>Any status</SelectItem>
              {["open", "in_progress", "blocked", "done", "archived"].map((s) => (
                <SelectItem key={s} value={s}>{s.replace("_", " ")}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <Select value={projectId} onValueChange={setProjectId}>
          <SelectTrigger className="w-44"><SelectValue placeholder="Project" /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>Any project</SelectItem>
            {projects.map((p) => (
              <SelectItem key={p.id} value={String(p.id)}>{p.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {isLoading && <div className="text-sm text-muted-foreground">Loading…</div>}

      {!isLoading && view === "board" && (
        <KanbanBoard
          items={boardItems}
          projectMap={projectMap}
          onItemClick={setDrawerItemId}
        />
      )}

      {!isLoading && view === "list" && (
        <div className="grid gap-2">
          {items.map((it) => (
            <ItemCard
              key={it.id}
              item={it}
              project={it.project_id ? projectMap.get(it.project_id) : null}
              onClick={() => setDrawerItemId(it.id)}
            />
          ))}
          {items.length === 0 && (
            <div className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">
              No matches.
            </div>
          )}
        </div>
      )}

      <ItemDrawer itemId={drawerItemId} onClose={() => setDrawerItemId(null)} />
    </div>
  );
}
