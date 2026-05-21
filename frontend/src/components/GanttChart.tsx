import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { GanttTask } from "@/types";

type ViewMode = "Day" | "Week" | "Month";

const LABEL_W = 260;
const ROW_H = 38;
const BAR_H = 18;
const HEADER_H = 46;
const PX_PER_DAY: Record<ViewMode, number> = { Day: 44, Week: 20, Month: 8 };
const PAD_DAYS = 7;

interface Props {
  tasks: GanttTask[];
  viewMode: ViewMode;
  onTaskClick?: (id: number) => void;
}

interface TreeNode {
  task: GanttTask;
  children: TreeNode[];
}

interface FlatRow {
  task: GanttTask;
  depth: number;
  hasChildren: boolean;
}

function buildTree(tasks: GanttTask[]): TreeNode[] {
  const nodes = new Map(tasks.map((t) => [t.id, { task: t, children: [] as TreeNode[] }]));
  const roots: TreeNode[] = [];
  for (const t of tasks) {
    const parentKey = t._parent_id !== null ? String(t._parent_id) : null;
    if (parentKey && nodes.has(parentKey)) {
      nodes.get(parentKey)!.children.push(nodes.get(t.id)!);
    } else {
      roots.push(nodes.get(t.id)!);
    }
  }
  return roots;
}

function flattenTree(nodes: TreeNode[], expanded: Set<string>, depth = 0): FlatRow[] {
  const rows: FlatRow[] = [];
  for (const n of nodes) {
    const hasChildren = n.children.length > 0;
    rows.push({ task: n.task, depth, hasChildren });
    if (hasChildren && expanded.has(n.task.id)) {
      rows.push(...flattenTree(n.children, expanded, depth + 1));
    }
  }
  return rows;
}

function toMs(d: Date | string) {
  return (typeof d === "string" ? new Date(d) : d).getTime();
}

function generateTicks(
  start: Date,
  end: Date,
  viewMode: ViewMode,
): { date: Date; label: string }[] {
  const ticks: { date: Date; label: string }[] = [];
  const cur = new Date(start);

  if (viewMode === "Day") {
    cur.setHours(0, 0, 0, 0);
    while (cur <= end) {
      ticks.push({
        date: new Date(cur),
        label: `${cur.getMonth() + 1}/${cur.getDate()}`,
      });
      cur.setDate(cur.getDate() + 1);
    }
  } else if (viewMode === "Week") {
    const dow = cur.getDay();
    cur.setDate(cur.getDate() + (dow === 1 ? 0 : dow === 0 ? 1 : 8 - dow));
    cur.setHours(0, 0, 0, 0);
    while (cur <= end) {
      ticks.push({
        date: new Date(cur),
        label: `${cur.getMonth() + 1}/${cur.getDate()}`,
      });
      cur.setDate(cur.getDate() + 7);
    }
  } else {
    cur.setDate(1);
    cur.setHours(0, 0, 0, 0);
    if (cur > start) cur.setMonth(cur.getMonth() - 1);
    while (cur <= end) {
      ticks.push({
        date: new Date(cur),
        label: cur.toLocaleString("default", { month: "short", year: "2-digit" }),
      });
      cur.setMonth(cur.getMonth() + 1);
    }
  }
  return ticks;
}

export function GanttChart({ tasks, viewMode, onTaskClick }: Props) {
  const parentIds = useMemo(
    () => new Set(tasks.map((t) => String(t._parent_id)).filter(Boolean)),
    [tasks],
  );

  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(parentIds));

  const tree = useMemo(() => buildTree(tasks), [tasks]);
  const rows = useMemo(() => flattenTree(tree, expanded), [tree, expanded]);

  const [rangeStart, rangeEnd] = useMemo(() => {
    if (!tasks.length) return [new Date(), new Date()];
    const padMs = PAD_DAYS * 86_400_000;
    const minMs = Math.min(...tasks.map((t) => toMs(t.start)));
    const maxMs = Math.max(...tasks.map((t) => toMs(t.end)));
    return [new Date(minMs - padMs), new Date(maxMs + padMs)];
  }, [tasks]);

  const pxPerDay = PX_PER_DAY[viewMode];
  const totalDays = (rangeEnd.getTime() - rangeStart.getTime()) / 86_400_000;
  const timelineW = Math.ceil(totalDays * pxPerDay);

  const ticks = useMemo(
    () => generateTicks(rangeStart, rangeEnd, viewMode),
    [rangeStart, rangeEnd, viewMode],
  );

  function dateToX(d: Date | string) {
    return ((toMs(d) - rangeStart.getTime()) / 86_400_000) * pxPerDay;
  }

  const todayX = dateToX(new Date());

  function toggle(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  if (!tasks.length) return null;

  return (
    <div
      className="overflow-auto rounded-xl border bg-card"
      style={{ maxHeight: "72vh" }}
    >
      <div style={{ width: LABEL_W + timelineW, minWidth: "100%" }}>
        {/* Sticky date header */}
        <div
          className="sticky top-0 z-20 flex border-b bg-card"
          style={{ height: HEADER_H }}
        >
          <div
            className="sticky left-0 z-30 shrink-0 border-r bg-card"
            style={{ width: LABEL_W }}
          />
          <div className="relative shrink-0" style={{ width: timelineW }}>
            {/* Today marker in header */}
            <div
              className="absolute top-0 z-10 h-full w-0.5 bg-rose-400/60"
              style={{ left: todayX }}
            />
            {ticks.map((tick) => {
              const x = dateToX(tick.date);
              return (
                <div
                  key={tick.date.toISOString()}
                  className="absolute top-0 flex h-full flex-col"
                  style={{ left: x }}
                >
                  <div className="h-full w-px bg-border/60" />
                  <span
                    className="absolute whitespace-nowrap text-[11px] text-muted-foreground"
                    style={{ top: HEADER_H / 2 - 7, left: 4 }}
                  >
                    {tick.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Task rows */}
        {rows.map(({ task, depth, hasChildren }) => {
          const barX = dateToX(task.start);
          const barEnd = dateToX(task.end);
          const barW = Math.max(barEnd - barX, 8);
          const isExpanded = expanded.has(task.id);
          const barTop = (ROW_H - BAR_H) / 2;

          return (
            <div
              key={task.id}
              className="flex border-b transition-colors hover:bg-muted/30"
              style={{ height: ROW_H }}
            >
              {/* Sticky label */}
              <div
                className="sticky left-0 z-10 flex shrink-0 items-center gap-1 truncate border-r bg-card px-2 text-sm"
                style={{ width: LABEL_W, paddingLeft: 8 + depth * 18 }}
              >
                {hasChildren ? (
                  <button
                    className="shrink-0 text-muted-foreground hover:text-foreground"
                    onClick={() => toggle(task.id)}
                  >
                    {isExpanded ? (
                      <ChevronDown className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" />
                    )}
                  </button>
                ) : (
                  <span className="w-3.5 shrink-0" />
                )}
                <span
                  className="mr-1 h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: task._color ?? "#5b8def" }}
                />
                <span className="truncate">{task.name}</span>
              </div>

              {/* Timeline cell */}
              <div
                className="relative shrink-0"
                style={{ width: timelineW, height: ROW_H }}
              >
                {/* Tick grid lines */}
                {ticks.map((tick) => (
                  <div
                    key={tick.date.toISOString()}
                    className="pointer-events-none absolute top-0 h-full w-px bg-border/40"
                    style={{ left: dateToX(tick.date) }}
                  />
                ))}
                {/* Today line */}
                <div
                  className="pointer-events-none absolute top-0 z-10 h-full w-0.5 bg-rose-400/50"
                  style={{ left: todayX }}
                />
                {/* Bar */}
                <button
                  className="absolute rounded-sm transition-all hover:brightness-90 focus:outline-none focus-visible:ring-2"
                  style={{
                    left: barX,
                    top: barTop,
                    width: barW,
                    height: BAR_H,
                    backgroundColor: task._color ?? "#5b8def",
                  }}
                  onClick={() => onTaskClick?.(Number(task.id))}
                  title={`${task.name}${task.progress ? ` · ${task.progress}%` : ""}`}
                >
                  {task.progress > 0 && task.progress < 100 && (
                    <div
                      className="pointer-events-none absolute right-0 top-0 h-full rounded-r-sm bg-black/20"
                      style={{ width: `${100 - task.progress}%` }}
                    />
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
