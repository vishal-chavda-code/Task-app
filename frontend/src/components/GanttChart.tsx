import { forwardRef, useImperativeHandle, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight } from "lucide-react";
import type { GanttTask, ItemStatus } from "@/types";

export type ViewMode = "Day" | "Week" | "Month" | "Quarter";

export interface GanttChartHandle {
  scrollToToday: () => void;
  scrollToStart: () => void;
}

interface Props {
  tasks: GanttTask[];
  viewMode: ViewMode;
  onTaskClick?: (id: number) => void;
}

const ROW_H = 36;
const BAR_H = 18;
const HEADER_UPPER_H = 26;
const HEADER_LOWER_H = 28;

const NAME_W = 260;
const DATE_W = 70;
const PCT_W = 50;
const LABEL_W = NAME_W + DATE_W + DATE_W + PCT_W;

const PX_PER_DAY: Record<ViewMode, number> = {
  Day: 38,
  Week: 14,
  Month: 5,
  Quarter: 2,
};
const PAD_DAYS_BEFORE = 7;
const PAD_DAYS_AFTER = 14;

const STATUS_DOT: Record<ItemStatus, string> = {
  open: "bg-slate-400",
  in_progress: "bg-blue-500",
  blocked: "bg-rose-500",
  done: "bg-emerald-500",
  archived: "bg-slate-300",
};

const MS_PER_DAY = 86_400_000;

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

function formatShort(date: string | Date) {
  const d = typeof date === "string" ? new Date(date) : date;
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

function daysBetween(a: string | Date, b: string | Date) {
  return Math.max(1, Math.round((toMs(b) - toMs(a)) / MS_PER_DAY) + 1);
}

function startOfMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

function startOfYear(d: Date) {
  return new Date(d.getFullYear(), 0, 1);
}

function startOfQuarter(d: Date) {
  return new Date(d.getFullYear(), Math.floor(d.getMonth() / 3) * 3, 1);
}

interface Range {
  start: Date;
  end: Date;
  label: string;
}

function majorRanges(start: Date, end: Date, mode: "month" | "year"): Range[] {
  const out: Range[] = [];
  let cur = mode === "month" ? startOfMonth(start) : startOfYear(start);
  while (cur <= end) {
    const next = new Date(cur);
    if (mode === "month") next.setMonth(next.getMonth() + 1);
    else next.setFullYear(next.getFullYear() + 1);
    const label =
      mode === "month"
        ? cur.toLocaleString("default", { month: "short", year: "numeric" })
        : String(cur.getFullYear());
    out.push({ start: new Date(cur), end: new Date(next), label });
    cur = next;
  }
  return out;
}

function minorTicks(
  start: Date,
  end: Date,
  viewMode: ViewMode,
): { date: Date; label: string }[] {
  const ticks: { date: Date; label: string }[] = [];
  const cur = new Date(start);
  if (viewMode === "Day") {
    cur.setHours(0, 0, 0, 0);
    while (cur <= end) {
      ticks.push({ date: new Date(cur), label: String(cur.getDate()) });
      cur.setDate(cur.getDate() + 1);
    }
  } else if (viewMode === "Week") {
    const dow = cur.getDay();
    cur.setDate(cur.getDate() + (dow === 1 ? 0 : dow === 0 ? 1 : 8 - dow));
    cur.setHours(0, 0, 0, 0);
    while (cur <= end) {
      ticks.push({ date: new Date(cur), label: `${cur.getMonth() + 1}/${cur.getDate()}` });
      cur.setDate(cur.getDate() + 7);
    }
  } else if (viewMode === "Month") {
    cur.setDate(1);
    cur.setHours(0, 0, 0, 0);
    while (cur <= end) {
      ticks.push({
        date: new Date(cur),
        label: cur.toLocaleString("default", { month: "short" }),
      });
      cur.setMonth(cur.getMonth() + 1);
    }
  } else {
    const q = startOfQuarter(cur);
    cur.setTime(q.getTime());
    while (cur <= end) {
      const qn = Math.floor(cur.getMonth() / 3) + 1;
      ticks.push({
        date: new Date(cur),
        label: `Q${qn} ${String(cur.getFullYear()).slice(-2)}`,
      });
      cur.setMonth(cur.getMonth() + 3);
    }
  }
  return ticks;
}

export const GanttChart = forwardRef<GanttChartHandle, Props>(function GanttChart(
  { tasks, viewMode, onTaskClick },
  ref,
) {
  const scrollRef = useRef<HTMLDivElement>(null);

  const parentIds = useMemo(
    () =>
      new Set(
        tasks
          .map((t) => (t._parent_id !== null ? String(t._parent_id) : null))
          .filter((x): x is string => Boolean(x)),
      ),
    [tasks],
  );

  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(parentIds));

  const tree = useMemo(() => buildTree(tasks), [tasks]);
  const rows = useMemo(() => flattenTree(tree, expanded), [tree, expanded]);

  const [rangeStart, rangeEnd] = useMemo(() => {
    if (!tasks.length) return [new Date(), new Date()];
    const minMs = Math.min(...tasks.map((t) => toMs(t.start)));
    const maxMs = Math.max(...tasks.map((t) => toMs(t.end)));
    return [
      new Date(minMs - PAD_DAYS_BEFORE * MS_PER_DAY),
      new Date(maxMs + PAD_DAYS_AFTER * MS_PER_DAY),
    ];
  }, [tasks]);

  const pxPerDay = PX_PER_DAY[viewMode];
  const totalDays = (rangeEnd.getTime() - rangeStart.getTime()) / MS_PER_DAY;
  const timelineW = Math.max(800, Math.ceil(totalDays * pxPerDay));

  const major = useMemo(
    () =>
      majorRanges(
        rangeStart,
        rangeEnd,
        viewMode === "Day" || viewMode === "Week" ? "month" : "year",
      ),
    [rangeStart, rangeEnd, viewMode],
  );

  const minor = useMemo(
    () => minorTicks(rangeStart, rangeEnd, viewMode),
    [rangeStart, rangeEnd, viewMode],
  );

  const weekends = useMemo(() => {
    if (viewMode !== "Day") return [] as Date[];
    const result: Date[] = [];
    const cur = new Date(rangeStart);
    cur.setHours(0, 0, 0, 0);
    while (cur <= rangeEnd) {
      const dow = cur.getDay();
      if (dow === 0 || dow === 6) result.push(new Date(cur));
      cur.setDate(cur.getDate() + 1);
    }
    return result;
  }, [rangeStart, rangeEnd, viewMode]);

  function dateToX(d: Date | string) {
    return ((toMs(d) - rangeStart.getTime()) / MS_PER_DAY) * pxPerDay;
  }

  const todayX = dateToX(new Date());
  const todayInRange = todayX >= 0 && todayX <= timelineW;

  useImperativeHandle(
    ref,
    () => ({
      scrollToToday: () => {
        if (!scrollRef.current || !todayInRange) return;
        const target = Math.max(0, todayX - 200);
        scrollRef.current.scrollTo({ left: target, behavior: "smooth" });
      },
      scrollToStart: () => {
        scrollRef.current?.scrollTo({ left: 0, behavior: "smooth" });
      },
    }),
    [todayX, todayInRange],
  );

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
      ref={scrollRef}
      className="h-full overflow-auto rounded-xl border bg-card text-sm"
    >
      <div style={{ width: LABEL_W + timelineW, minWidth: "100%" }}>
        {/* Sticky header */}
        <div className="sticky top-0 z-30 bg-card">
          {/* Upper tier (months or years) */}
          <div
            className="flex border-b bg-muted/30"
            style={{ height: HEADER_UPPER_H }}
          >
            <div
              className="sticky left-0 z-30 shrink-0 border-r bg-muted/30"
              style={{ width: LABEL_W }}
            />
            <div className="relative shrink-0" style={{ width: timelineW }}>
              {major.map((m) => {
                const x = dateToX(m.start);
                const w = dateToX(m.end) - x;
                return (
                  <div
                    key={m.start.toISOString()}
                    className="absolute top-0 flex h-full items-center border-r border-border/60 px-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground"
                    style={{ left: x, width: w }}
                  >
                    {m.label}
                  </div>
                );
              })}
            </div>
          </div>
          {/* Lower tier (days/weeks/months/quarters) + label column headers */}
          <div className="flex border-b" style={{ height: HEADER_LOWER_H }}>
            <div
              className="sticky left-0 z-30 flex shrink-0 border-r bg-card text-[11px] font-medium text-muted-foreground"
              style={{ width: LABEL_W }}
            >
              <div className="flex items-center px-2" style={{ width: NAME_W }}>
                Task
              </div>
              <div
                className="flex items-center justify-end border-l border-border/60 px-2"
                style={{ width: DATE_W }}
              >
                Start
              </div>
              <div
                className="flex items-center justify-end border-l border-border/60 px-2"
                style={{ width: DATE_W }}
              >
                Due
              </div>
              <div
                className="flex items-center justify-end border-l border-border/60 px-2"
                style={{ width: PCT_W }}
              >
                %
              </div>
            </div>
            <div className="relative shrink-0" style={{ width: timelineW }}>
              {todayInRange && (
                <div
                  className="absolute top-0 z-10 h-full w-0.5 bg-rose-500"
                  style={{ left: todayX }}
                />
              )}
              {minor.map((tick, i) => {
                const x = dateToX(tick.date);
                const nextX = i + 1 < minor.length ? dateToX(minor[i + 1].date) : timelineW;
                const w = nextX - x;
                return (
                  <div
                    key={tick.date.toISOString()}
                    className="absolute top-0 flex h-full items-center justify-center border-r border-border/40 text-[10px] text-muted-foreground"
                    style={{ left: x, width: w }}
                  >
                    {tick.label}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Rows */}
        {rows.map(({ task, depth, hasChildren }, idx) => {
          const isExpanded = expanded.has(task.id);
          const barStart = dateToX(task.start);
          const barEnd = dateToX(task.end);
          const isMilestone = task.start === task.end;
          const barTop = (ROW_H - BAR_H) / 2;
          const duration = daysBetween(task.start, task.end);
          const bg = task._color ?? "#5b8def";
          const zebra = idx % 2 === 1;

          return (
            <div
              key={task.id}
              className={`group flex border-b border-border/60 hover:bg-accent/40 ${zebra ? "bg-muted/10" : ""}`}
              style={{ height: ROW_H }}
            >
              {/* Sticky label area */}
              <div
                className={`sticky left-0 z-20 flex shrink-0 border-r ${zebra ? "bg-card" : "bg-card"} group-hover:bg-accent/40`}
                style={{ width: LABEL_W }}
              >
                {/* Name + indent + chevron + status dot */}
                <div
                  className="flex items-center gap-1.5 truncate px-2"
                  style={{ width: NAME_W, paddingLeft: 8 + depth * 18 }}
                >
                  {hasChildren ? (
                    <button
                      className="shrink-0 rounded text-muted-foreground hover:text-foreground"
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
                    className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT[task._status]}`}
                    title={`${task._status}`}
                  />
                  <button
                    className="truncate text-left hover:underline"
                    title={task.name}
                    onClick={() => onTaskClick?.(Number(task.id))}
                  >
                    {task.name}
                  </button>
                </div>
                {/* Start date */}
                <div
                  className="flex items-center justify-end border-l border-border/60 px-2 text-xs tabular-nums text-muted-foreground"
                  style={{ width: DATE_W }}
                >
                  {formatShort(task.start)}
                </div>
                {/* Due date */}
                <div
                  className="flex items-center justify-end border-l border-border/60 px-2 text-xs tabular-nums text-muted-foreground"
                  style={{ width: DATE_W }}
                >
                  {formatShort(task.end)}
                </div>
                {/* Progress */}
                <div
                  className="flex items-center justify-end border-l border-border/60 px-2 text-xs tabular-nums"
                  style={{ width: PCT_W }}
                >
                  {task.progress}%
                </div>
              </div>

              {/* Timeline cell */}
              <div
                className="relative shrink-0"
                style={{ width: timelineW, height: ROW_H }}
              >
                {/* Weekend shading */}
                {weekends.map((d) => (
                  <div
                    key={d.toISOString()}
                    className="pointer-events-none absolute top-0 h-full bg-muted/40"
                    style={{ left: dateToX(d), width: pxPerDay }}
                  />
                ))}
                {/* Major tick lines (stronger) */}
                {major.map((m) => (
                  <div
                    key={`maj-${m.start.toISOString()}`}
                    className="pointer-events-none absolute top-0 h-full w-px bg-border/60"
                    style={{ left: dateToX(m.start) }}
                  />
                ))}
                {/* Minor tick lines (subtle) */}
                {minor.map((tick) => (
                  <div
                    key={`min-${tick.date.toISOString()}`}
                    className="pointer-events-none absolute top-0 h-full w-px bg-border/25"
                    style={{ left: dateToX(tick.date) }}
                  />
                ))}
                {/* Today line */}
                {todayInRange && (
                  <div
                    className="pointer-events-none absolute top-0 z-10 h-full w-0.5 bg-rose-500/60"
                    style={{ left: todayX }}
                  />
                )}

                {/* Bar or milestone */}
                {isMilestone ? (
                  <button
                    className="absolute z-10 cursor-pointer focus:outline-none focus-visible:ring-2"
                    style={{
                      left: barStart - BAR_H / 2,
                      top: (ROW_H - BAR_H) / 2,
                      width: BAR_H,
                      height: BAR_H,
                    }}
                    onClick={() => onTaskClick?.(Number(task.id))}
                    title={`${task.name} · milestone · ${formatShort(task.start)}`}
                  >
                    <div
                      className="h-full w-full rotate-45 border border-white/20 shadow-sm"
                      style={{ backgroundColor: bg }}
                    />
                  </button>
                ) : (
                  <button
                    className="group/bar absolute z-10 flex items-center overflow-hidden rounded-sm border border-black/10 shadow-sm transition-all hover:brightness-95 focus:outline-none focus-visible:ring-2"
                    style={{
                      left: barStart,
                      top: barTop,
                      width: Math.max(barEnd - barStart, 8),
                      height: BAR_H,
                      backgroundColor: `${bg}55`,
                    }}
                    onClick={() => onTaskClick?.(Number(task.id))}
                    title={`${task.name}\n${formatShort(task.start)} → ${formatShort(task.end)} · ${duration}d · ${task.progress}%`}
                  >
                    {/* Filled progress portion */}
                    <div
                      className="h-full"
                      style={{
                        width: `${task.progress}%`,
                        backgroundColor: bg,
                      }}
                    />
                    {/* Status indicator on bar end */}
                    {task._status === "blocked" && (
                      <AlertTriangle className="absolute right-1 top-1/2 h-3 w-3 -translate-y-1/2 text-rose-100 drop-shadow" />
                    )}
                    {task._status === "done" && (
                      <CheckCircle2 className="absolute right-1 top-1/2 h-3 w-3 -translate-y-1/2 text-emerald-50 drop-shadow" />
                    )}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
});
