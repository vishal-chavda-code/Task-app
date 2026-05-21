import { format, parseISO } from "date-fns";
import { Calendar, FolderKanban, Link as LinkIcon } from "lucide-react";
import { TypeBadge } from "@/components/TypeBadge";
import { cn } from "@/lib/utils";
import type { Item, Project } from "@/types";

interface Props {
  item: Item;
  project?: Project | null;
  onClick?: (item: Item) => void;
  className?: string;
}

const PRIORITY_DOT: Record<string, string> = {
  urgent: "bg-red-500",
  high: "bg-orange-400",
  medium: "bg-yellow-400",
  low: "bg-emerald-400",
};

export function ItemCard({ item, project, onClick, className }: Props) {
  const due = item.due_date ? format(parseISO(item.due_date), "MMM d") : null;
  const status = item.status;
  return (
    <button
      type="button"
      onClick={() => onClick?.(item)}
      className={cn(
        "w-full text-left rounded-lg border bg-card p-3 transition-colors hover:bg-accent/30",
        status === "done" && "opacity-60",
        className,
      )}
    >
      <div className="flex items-center gap-2 mb-1">
        <TypeBadge type={item.type} />
        {item.priority && (
          <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
            <span className={cn("h-1.5 w-1.5 rounded-full", PRIORITY_DOT[item.priority])} />
            {item.priority}
          </span>
        )}
        {status !== "open" && (
          <span className="text-[11px] text-muted-foreground capitalize">{status.replace("_", " ")}</span>
        )}
      </div>
      <div className={cn("font-medium text-sm", status === "done" && "line-through")}>
        {item.title}
      </div>
      {item.body && (
        <div className="text-xs text-muted-foreground line-clamp-2 mt-0.5">{item.body}</div>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
        {project && (
          <span className="inline-flex items-center gap-1">
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ background: project.color }}
            />
            {project.name}
          </span>
        )}
        {!project && item.project_id === null && (
          <span className="inline-flex items-center gap-1 text-amber-600">
            <FolderKanban className="h-3 w-3" /> no project
          </span>
        )}
        {due && (
          <span className="inline-flex items-center gap-1">
            <Calendar className="h-3 w-3" /> {due}
          </span>
        )}
        {item.parent_id !== null && (
          <span className="inline-flex items-center gap-1">
            <LinkIcon className="h-3 w-3" /> parent #{item.parent_id}
          </span>
        )}
        {item.source && <span className="italic">{item.source}</span>}
        {item.tags.slice(0, 3).map((t) => (
          <span key={t} className="rounded bg-secondary px-1 py-0.5">
            #{t}
          </span>
        ))}
      </div>
    </button>
  );
}
