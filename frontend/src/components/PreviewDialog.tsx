import { useEffect, useState } from "react";
import { AlertCircle, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { ProjectPicker } from "@/components/ProjectPicker";
import { ParentPicker } from "@/components/ParentPicker";
import { TagInput } from "@/components/TagInput";
import { TypeBadge } from "@/components/TypeBadge";
import { toast } from "@/components/ui/use-toast";
import { useConfirmItems } from "@/hooks/useItems";
import {
  ITEM_PRIORITIES,
  ITEM_TYPES,
  type ItemType,
  type ItemPriority,
  type PreviewResponse,
  type ProposedItem,
} from "@/types";
import { cn } from "@/lib/utils";

interface Props {
  preview: PreviewResponse | null;
  onClose: () => void;
}

const REQUIRED_BY_TYPE: Record<ItemType, string[]> = {
  task: ["title", "project_id"],
  deliverable: ["title", "project_id"],
  note: ["title"],
  idea: ["title"],
  reference: ["title", "body"],
};
const RECOMMENDED_BY_TYPE: Record<ItemType, string[]> = {
  task: ["due_date", "priority"],
  deliverable: ["due_date"],
  note: ["project_id", "tags"],
  idea: ["tags"],
  reference: ["project_id", "tags"],
};

function isEmpty(v: unknown) {
  if (v === null || v === undefined) return true;
  if (typeof v === "string") return v.trim() === "";
  if (Array.isArray(v)) return v.length === 0;
  return false;
}

function recomputeGaps(p: ProposedItem): ProposedItem {
  const lookup = p as unknown as Record<string, unknown>;
  const req = (REQUIRED_BY_TYPE[p.type] ?? []).filter((f) => isEmpty(lookup[f]));
  const rec = (RECOMMENDED_BY_TYPE[p.type] ?? []).filter((f) => isEmpty(lookup[f]));
  return { ...p, missing_required: req, missing_recommended: rec };
}

export function PreviewDialog({ preview, onClose }: Props) {
  const [items, setItems] = useState<ProposedItem[]>([]);
  const confirm = useConfirmItems();

  useEffect(() => {
    if (preview) setItems(preview.items.map(recomputeGaps));
  }, [preview]);

  const update = (idx: number, patch: Partial<ProposedItem>) => {
    setItems((prev) => prev.map((p, i) => (i === idx ? recomputeGaps({ ...p, ...patch }) : p)));
  };

  const removeAt = (idx: number) => setItems((prev) => prev.filter((_, i) => i !== idx));

  const totalMissingRequired = items.reduce((n, p) => n + p.missing_required.length, 0);
  const totalMissingRecommended = items.reduce((n, p) => n + p.missing_recommended.length, 0);
  const canSave = items.length > 0 && totalMissingRequired === 0;

  const onConfirm = async () => {
    if (!canSave) return;
    if (totalMissingRecommended > 0) {
      const ok = window.confirm(
        `${totalMissingRecommended} recommended field(s) are empty. Save anyway?`,
      );
      if (!ok) return;
    }
    try {
      const saved = await confirm.mutateAsync(items);
      toast({ title: `Saved ${saved.length} item${saved.length === 1 ? "" : "s"}` });
      onClose();
    } catch (err) {
      toast({
        title: "Save failed",
        description: String((err as Error).message ?? err),
        variant: "destructive",
      });
    }
  };

  return (
    <Dialog
      open={preview !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            Review {items.length} proposed item{items.length === 1 ? "" : "s"}
          </DialogTitle>
          <DialogDescription>
            {preview?.ai_used
              ? "Edit anything before saving. Required fields (red) must be filled in."
              : "AI is off — only a single fallback item was created. Set LLM_* env vars to enable classification."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 max-h-[55vh] overflow-y-auto pr-1">
          {items.map((p, idx) => (
            <ProposedItemCard
              key={idx}
              item={p}
              onChange={(patch) => update(idx, patch)}
              onRemove={() => removeAt(idx)}
            />
          ))}
          {items.length === 0 && (
            <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
              No items left. Close to start over.
            </div>
          )}
        </div>

        <DialogFooter className="gap-2">
          {totalMissingRequired > 0 && (
            <span className="mr-auto inline-flex items-center gap-1 text-xs text-destructive">
              <AlertCircle className="h-3 w-3" />
              {totalMissingRequired} required field{totalMissingRequired === 1 ? "" : "s"} missing
            </span>
          )}
          {totalMissingRequired === 0 && totalMissingRecommended > 0 && (
            <span className="mr-auto inline-flex items-center gap-1 text-xs text-amber-600">
              <AlertCircle className="h-3 w-3" />
              {totalMissingRecommended} recommended field{totalMissingRecommended === 1 ? "" : "s"} empty
            </span>
          )}
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={onConfirm} disabled={!canSave || confirm.isPending}>
            {confirm.isPending ? "Saving…" : `Save ${items.length}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ProposedItemCard({
  item,
  onChange,
  onRemove,
}: {
  item: ProposedItem;
  onChange: (patch: Partial<ProposedItem>) => void;
  onRemove: () => void;
}) {
  const missing = new Set([...item.missing_required, ...item.missing_recommended]);
  const required = new Set(item.missing_required);

  const fieldClass = (name: string) =>
    cn(
      required.has(name) && "ring-2 ring-destructive ring-offset-1",
      !required.has(name) && missing.has(name) && "ring-2 ring-amber-400 ring-offset-1",
    );

  return (
    <div className="rounded-lg border bg-card p-3 space-y-2">
      <div className="flex items-start gap-2">
        <Select value={item.type} onValueChange={(v) => onChange({ type: v as ItemType })}>
          <SelectTrigger className="h-8 w-32 text-xs">
            <SelectValue>
              <TypeBadge type={item.type} />
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {ITEM_TYPES.map((t) => (
              <SelectItem key={t} value={t}>
                <TypeBadge type={t} />
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          value={item.title}
          onChange={(e) => onChange({ title: e.target.value })}
          placeholder="Title"
          className={cn("flex-1 h-8", fieldClass("title"))}
        />
        <Button variant="ghost" size="icon" onClick={onRemove} className="h-8 w-8">
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>

      {(item.body || item.type === "reference" || item.body.length > 0) && (
        <Textarea
          value={item.body}
          onChange={(e) => onChange({ body: e.target.value })}
          placeholder="Body / details (optional)"
          rows={2}
          className={cn("text-sm", fieldClass("body"))}
        />
      )}

      <div className="grid grid-cols-2 gap-2 text-xs">
        <div>
          <Label className="text-[10px] text-muted-foreground uppercase">Project</Label>
          <div className={fieldClass("project_id")}>
            <ProjectPicker
              value={item.project_id}
              hint={item.project_hint}
              onChange={(id) => onChange({ project_id: id, project_hint: null, parent_id: null })}
            />
          </div>
        </div>
        <div>
          <Label className="text-[10px] text-muted-foreground uppercase">Parent</Label>
          <ParentPicker
            value={item.parent_id}
            projectId={item.project_id}
            hint={item.parent_hint}
            onChange={(id) => onChange({ parent_id: id, parent_hint: null })}
          />
        </div>
        <div>
          <Label className="text-[10px] text-muted-foreground uppercase">Due</Label>
          <Input
            type="date"
            value={item.due_date ?? ""}
            onChange={(e) => onChange({ due_date: e.target.value || null })}
            className={cn("h-8", fieldClass("due_date"))}
          />
        </div>
        <div>
          <Label className="text-[10px] text-muted-foreground uppercase">Start</Label>
          <Input
            type="date"
            value={item.start_date ?? ""}
            onChange={(e) => onChange({ start_date: e.target.value || null })}
            className="h-8"
          />
        </div>
        <div>
          <Label className="text-[10px] text-muted-foreground uppercase">Priority</Label>
          <div className={fieldClass("priority")}>
            <Select
              value={item.priority ?? "__none__"}
              onValueChange={(v) =>
                onChange({ priority: v === "__none__" ? null : (v as ItemPriority) })
              }
            >
              <SelectTrigger className="h-8">
                <SelectValue placeholder="—" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">—</SelectItem>
                {ITEM_PRIORITIES.map((p) => (
                  <SelectItem key={p} value={p}>
                    {p}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div>
          <Label className="text-[10px] text-muted-foreground uppercase">Source</Label>
          <Input
            value={item.source ?? ""}
            onChange={(e) => onChange({ source: e.target.value || null })}
            placeholder="e.g. Teams: Brian"
            className="h-8"
          />
        </div>
      </div>

      <div>
        <Label className="text-[10px] text-muted-foreground uppercase">Tags</Label>
        <div className={fieldClass("tags")}>
          <TagInput value={item.tags} onChange={(t) => onChange({ tags: t })} />
        </div>
      </div>

      {(item.missing_required.length > 0 || item.missing_recommended.length > 0) && (
        <>
          <Separator />
          <div className="text-[11px] space-y-0.5">
            {item.missing_required.length > 0 && (
              <div className="text-destructive">
                <span className="font-medium">Needed:</span> {item.missing_required.join(", ")}
              </div>
            )}
            {item.missing_recommended.length > 0 && (
              <div className="text-amber-600">
                <span className="font-medium">Worth adding:</span> {item.missing_recommended.join(", ")}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
