import { cn } from "@/lib/utils";
import type { ItemType } from "@/types";

const LABELS: Record<ItemType, string> = {
  task: "Task",
  deliverable: "Deliverable",
  note: "Note",
  idea: "Idea",
  reference: "Reference",
};

export function TypeBadge({ type, className }: { type: ItemType; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
        `type-${type}`,
        className,
      )}
    >
      {LABELS[type]}
    </span>
  );
}
