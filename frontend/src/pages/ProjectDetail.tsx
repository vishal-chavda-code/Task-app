import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ChevronDown, ChevronRight, LayoutGrid, List } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ItemCard } from "@/components/ItemCard";
import { ItemDrawer } from "@/components/ItemDrawer";
import { KanbanBoard } from "@/components/KanbanBoard";
import { useItems } from "@/hooks/useItems";
import { useProjects } from "@/hooks/useProjects";
import type { Item } from "@/types";

export function ProjectDetail() {
  const { id } = useParams<{ id: string }>();
  const projectId = Number(id);
  const { data: projects = [] } = useProjects();
  const project = projects.find((p) => p.id === projectId);
  const { data: items = [], isLoading } = useItems({ project_id: projectId, limit: 1000 });
  const [drawerItemId, setDrawerItemId] = useState<number | null>(null);
  const [view, setView] = useState<"tree" | "board">("board");

  const projectMap = useMemo(
    () => new Map(projects.map((p) => [p.id, p])),
    [projects],
  );

  const tree = useMemo(() => {
    const byParent = new Map<number | null, Item[]>();
    for (const it of items) {
      const arr = byParent.get(it.parent_id) ?? [];
      arr.push(it);
      byParent.set(it.parent_id, arr);
    }
    return byParent;
  }, [items]);

  // Board excludes archived items
  const boardItems = useMemo(
    () => items.filter((i) => i.status !== "archived"),
    [items],
  );

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between">
        <div>
          <Link to="/projects" className="text-xs text-muted-foreground hover:underline">
            ← All projects
          </Link>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight flex items-center gap-2">
            {project && (
              <span
                className="inline-block h-3 w-3 rounded-full"
                style={{ background: project.color }}
              />
            )}
            {project?.name ?? "Project"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {items.length} item{items.length === 1 ? "" : "s"}
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg border p-1">
          <Button
            variant={view === "board" ? "secondary" : "ghost"}
            size="sm"
            className="h-7 px-2"
            onClick={() => setView("board")}
          >
            <LayoutGrid className="h-3.5 w-3.5 mr-1" /> Board
          </Button>
          <Button
            variant={view === "tree" ? "secondary" : "ghost"}
            size="sm"
            className="h-7 px-2"
            onClick={() => setView("tree")}
          >
            <List className="h-3.5 w-3.5 mr-1" /> Tree
          </Button>
        </div>
      </div>

      {isLoading && <div className="text-sm text-muted-foreground">Loading…</div>}

      {!isLoading && items.length === 0 && (
        <div className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">
          No items yet — capture something in the Inbox and assign it to this project.
        </div>
      )}

      {!isLoading && items.length > 0 && view === "board" && (
        <KanbanBoard
          items={boardItems}
          projectMap={projectMap}
          onItemClick={setDrawerItemId}
        />
      )}

      {!isLoading && items.length > 0 && view === "tree" && (
        <div className="space-y-2">
          {(tree.get(null) ?? []).map((it) => (
            <TreeNode
              key={it.id}
              item={it}
              childrenMap={tree}
              projectMap={projectMap}
              onOpen={setDrawerItemId}
              depth={0}
            />
          ))}
        </div>
      )}

      <ItemDrawer itemId={drawerItemId} onClose={() => setDrawerItemId(null)} />
    </div>
  );
}

function TreeNode({
  item,
  childrenMap,
  projectMap,
  onOpen,
  depth,
}: {
  item: Item;
  childrenMap: Map<number | null, Item[]>;
  projectMap: Map<number, import("@/types").Project>;
  onOpen: (id: number) => void;
  depth: number;
}) {
  const [expanded, setExpanded] = useState(true);
  const children = childrenMap.get(item.id) ?? [];
  const hasChildren = children.length > 0;

  return (
    <div style={{ marginLeft: depth * 16 }}>
      <div className="flex items-start gap-1">
        {hasChildren ? (
          <button
            onClick={() => setExpanded((e) => !e)}
            className="mt-2 text-muted-foreground hover:text-foreground"
            type="button"
          >
            {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          </button>
        ) : (
          <span className="w-4" />
        )}
        <div className="flex-1">
          <ItemCard
            item={item}
            project={item.project_id ? projectMap.get(item.project_id) : null}
            onClick={() => onOpen(item.id)}
          />
        </div>
      </div>
      {expanded && hasChildren && (
        <div className="mt-1 space-y-1">
          {children.map((c) => (
            <TreeNode
              key={c.id}
              item={c}
              childrenMap={childrenMap}
              projectMap={projectMap}
              onOpen={onOpen}
              depth={depth + 1}
            />
          ))}
        </div>
      )}
    </div>
  );
}
