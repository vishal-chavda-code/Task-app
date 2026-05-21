import { useState } from "react";
import { ItemCard } from "@/components/ItemCard";
import { useUpdateItem } from "@/hooks/useItems";
import { toast } from "@/components/ui/use-toast";
import { cn } from "@/lib/utils";
import type { Item, ItemStatus, Project } from "@/types";

const COLUMNS: { status: ItemStatus; label: string; top: string; count: string }[] = [
  { status: "open",        label: "Open",        top: "border-t-blue-500",    count: "bg-blue-500/10 text-blue-300" },
  { status: "in_progress", label: "In Progress", top: "border-t-violet-500",  count: "bg-violet-500/10 text-violet-300" },
  { status: "blocked",     label: "Blocked",     top: "border-t-red-500",     count: "bg-red-500/10 text-red-300" },
  { status: "done",        label: "Done",        top: "border-t-emerald-500", count: "bg-emerald-500/10 text-emerald-300" },
];

interface Props {
  items: Item[];
  projectMap: Map<number, Project>;
  onItemClick: (id: number) => void;
}

export function KanbanBoard({ items, projectMap, onItemClick }: Props) {
  const update = useUpdateItem();
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [overStatus, setOverStatus] = useState<ItemStatus | null>(null);

  const drop = async (targetStatus: ItemStatus) => {
    const item = items.find((i) => i.id === draggingId);
    setDraggingId(null);
    setOverStatus(null);
    if (!item || item.status === targetStatus) return;
    try {
      await update.mutateAsync({ id: item.id, status: targetStatus });
    } catch (err) {
      toast({
        title: "Status update failed",
        description: String((err as Error).message ?? err),
        variant: "destructive",
      });
    }
  };

  return (
    <div className="grid grid-cols-4 gap-3 items-start">
      {COLUMNS.map(({ status, label, top, count }) => {
        const col = items.filter((i) => i.status === status);
        const isOver = overStatus === status;
        return (
          <div
            key={status}
            onDragOver={(e) => { e.preventDefault(); setOverStatus(status); }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) setOverStatus(null);
            }}
            onDrop={() => void drop(status)}
            className={cn(
              "rounded-xl border border-border border-t-2 bg-card p-3 min-h-[160px] transition-all duration-150",
              top,
              isOver && "ring-2 ring-primary/40 bg-primary/5",
            )}
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {label}
              </span>
              <span className={cn("text-xs font-semibold rounded-full px-2 py-0.5", count)}>
                {col.length}
              </span>
            </div>

            <div className="space-y-2">
              {col.map((item) => (
                <div
                  key={item.id}
                  draggable
                  onDragStart={(e) => {
                    setDraggingId(item.id);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDragEnd={() => { setDraggingId(null); setOverStatus(null); }}
                  className={cn(
                    "cursor-grab active:cursor-grabbing select-none transition-opacity",
                    draggingId === item.id && "opacity-30",
                  )}
                >
                  <ItemCard
                    item={item}
                    project={item.project_id ? projectMap.get(item.project_id) : null}
                    onClick={() => onItemClick(item.id)}
                  />
                </div>
              ))}

              {col.length === 0 && (
                <div
                  className={cn(
                    "rounded-lg border-2 border-dashed p-4 text-center text-xs text-muted-foreground transition-colors",
                    isOver ? "border-primary/40 bg-primary/5" : "border-border",
                  )}
                >
                  Drop here
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
