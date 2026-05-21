import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ProjectPicker } from "@/components/ProjectPicker";
import { ParentPicker } from "@/components/ParentPicker";
import { TagInput } from "@/components/TagInput";
import { TypeBadge } from "@/components/TypeBadge";
import { toast } from "@/components/ui/use-toast";
import { useDeleteItem, useItem, useSnoozeItem, useUpdateItem } from "@/hooks/useItems";
import {
  ITEM_PRIORITIES,
  ITEM_STATUSES,
  ITEM_TYPES,
  type Item,
  type ItemPriority,
  type ItemStatus,
  type ItemType,
} from "@/types";

interface Props {
  itemId: number | null;
  onClose: () => void;
}

export function ItemDrawer({ itemId, onClose }: Props) {
  const { data: item } = useItem(itemId);
  const update = useUpdateItem();
  const del = useDeleteItem();
  const snooze = useSnoozeItem();

  const [local, setLocal] = useState<Item | null>(item ?? null);
  useEffect(() => {
    setLocal(item ?? null);
  }, [item]);

  const patch = async (changes: Partial<Item>) => {
    if (!local) return;
    setLocal({ ...local, ...changes });
    try {
      await update.mutateAsync({ id: local.id, ...changes });
    } catch (err) {
      toast({
        title: "Update failed",
        description: String((err as Error).message ?? err),
        variant: "destructive",
      });
    }
  };

  return (
    <Sheet
      open={itemId !== null}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <SheetContent side="right" className="w-full sm:max-w-lg">
        {!local && itemId !== null && (
          <div className="py-12 text-center text-sm text-muted-foreground">Loading…</div>
        )}
        {local && (
          <>
            <SheetHeader>
              <SheetTitle className="flex items-center gap-2">
                <TypeBadge type={local.type} /> Item #{local.id}
              </SheetTitle>
            </SheetHeader>

            <div className="mt-4 space-y-3">
              <div>
                <Label className="text-xs">Title</Label>
                <Input value={local.title} onChange={(e) => setLocal({ ...local, title: e.target.value })} onBlur={(e) => patch({ title: e.target.value })} />
              </div>

              <div>
                <Label className="text-xs">Body</Label>
                <Textarea
                  value={local.body}
                  rows={4}
                  onChange={(e) => setLocal({ ...local, body: e.target.value })}
                  onBlur={(e) => patch({ body: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-xs">Type</Label>
                  <Select value={local.type} onValueChange={(v) => patch({ type: v as ItemType })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {ITEM_TYPES.map((t) => (
                        <SelectItem key={t} value={t}>{t}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-xs">Status</Label>
                  <Select value={local.status} onValueChange={(v) => patch({ status: v as ItemStatus })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {ITEM_STATUSES.map((s) => (
                        <SelectItem key={s} value={s}>{s.replace("_", " ")}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-xs">Priority</Label>
                  <Select
                    value={local.priority ?? "__none__"}
                    onValueChange={(v) =>
                      patch({ priority: v === "__none__" ? null : (v as ItemPriority) })
                    }
                  >
                    <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">—</SelectItem>
                      {ITEM_PRIORITIES.map((p) => (
                        <SelectItem key={p} value={p}>{p}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-xs">Start</Label>
                  <Input
                    type="date"
                    value={local.start_date ?? ""}
                    onChange={(e) => patch({ start_date: e.target.value || null })}
                  />
                </div>
                <div>
                  <Label className="text-xs">Due</Label>
                  <Input
                    type="date"
                    value={local.due_date ?? ""}
                    onChange={(e) => patch({ due_date: e.target.value || null })}
                  />
                </div>
                <div>
                  <Label className="text-xs">Source</Label>
                  <Input
                    value={local.source ?? ""}
                    onChange={(e) => setLocal({ ...local, source: e.target.value })}
                    onBlur={(e) => patch({ source: e.target.value || null })}
                  />
                </div>
              </div>

              <div>
                <Label className="text-xs">Project</Label>
                <ProjectPicker
                  value={local.project_id}
                  onChange={(id) => patch({ project_id: id, parent_id: null })}
                />
              </div>
              <div>
                <Label className="text-xs">Parent</Label>
                <ParentPicker
                  value={local.parent_id}
                  projectId={local.project_id}
                  onChange={(id) => patch({ parent_id: id })}
                />
              </div>

              <div>
                <Label className="text-xs">Tags</Label>
                <TagInput value={local.tags} onChange={(t) => patch({ tags: t })} />
              </div>

              <div className="border-t pt-3 flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    const tomorrow = new Date();
                    tomorrow.setDate(tomorrow.getDate() + 1);
                    tomorrow.setHours(9, 0, 0, 0);
                    try {
                      await snooze.mutateAsync({ id: local.id, until: tomorrow.toISOString() });
                      toast({ title: "Snoozed until tomorrow 9am" });
                    } catch (err) {
                      toast({ title: "Snooze failed", description: String((err as Error).message ?? err), variant: "destructive" });
                    }
                  }}
                >
                  Snooze 1 day
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    const next = new Date();
                    next.setDate(next.getDate() + 7);
                    next.setHours(9, 0, 0, 0);
                    try {
                      await snooze.mutateAsync({ id: local.id, until: next.toISOString() });
                      toast({ title: "Snoozed 1 week" });
                    } catch (err) {
                      toast({ title: "Snooze failed", description: String((err as Error).message ?? err), variant: "destructive" });
                    }
                  }}
                >
                  Snooze 1 week
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  className="ml-auto"
                  onClick={async () => {
                    if (!window.confirm("Delete this item? Children will also be deleted.")) return;
                    try {
                      await del.mutateAsync(local.id);
                      onClose();
                    } catch (err) {
                      toast({ title: "Delete failed", description: String((err as Error).message ?? err), variant: "destructive" });
                    }
                  }}
                >
                  <Trash2 className="h-4 w-4 mr-1" />
                  Delete
                </Button>
              </div>

              {local.raw_text && (
                <details className="text-[11px] text-muted-foreground">
                  <summary className="cursor-pointer">Original capture</summary>
                  <pre className="mt-1 whitespace-pre-wrap rounded border bg-muted/30 p-2 text-foreground">
                    {local.raw_text}
                  </pre>
                </details>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
