import { useState } from "react";
import { Plus } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/use-toast";
import { useItems } from "@/hooks/useItems";
import * as api from "@/api/client";

interface Props {
  value: number | null;
  onChange: (id: number | null) => void;
  projectId: number | null;
  hint?: string | null;
}

const NONE = "__none__";

export function ParentPicker({ value, onChange, projectId, hint }: Props) {
  const qc = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState(hint ?? "");
  const [creating, setCreating] = useState(false);

  const { data: candidates = [] } = useItems(
    projectId !== null
      ? { project_id: projectId, limit: 200 }
      : { limit: 0 },
  );

  const parents = candidates.filter((c) => c.type === "deliverable" || c.type === "note");

  const createDeliverable = async () => {
    if (!projectId || !newName.trim()) return;
    setCreating(true);
    try {
      const saved = await api.confirmItems([
        {
          type: "deliverable",
          title: newName.trim(),
          body: "",
          status: "open",
          project_id: projectId,
          parent_id: null,
          priority: null,
          start_date: null,
          due_date: null,
          tags: [],
          source: null,
          source_meta: null,
          raw_text: "",
          classification_meta: null,
          missing_required: [],
          missing_recommended: [],
          project_hint: null,
          parent_hint: null,
        },
      ]);
      qc.invalidateQueries({ queryKey: ["items"] });
      onChange(saved[0].id);
      setShowCreate(false);
      setNewName("");
      toast({ title: `Created deliverable "${saved[0].title}"` });
    } catch (err) {
      toast({
        title: "Create failed",
        description: String((err as Error).message ?? err),
        variant: "destructive",
      });
    } finally {
      setCreating(false);
    }
  };

  if (projectId === null) {
    return <div className="text-xs text-muted-foreground py-1">Pick a project first</div>;
  }

  return (
    <div className="space-y-1">
      <Select
        value={value === null ? NONE : String(value)}
        onValueChange={(v) => onChange(v === NONE ? null : Number(v))}
      >
        <SelectTrigger>
          <SelectValue placeholder={hint ? `"${hint}" (unresolved)` : "No parent"} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>No parent</SelectItem>
          {parents.map((d) => (
            <SelectItem key={d.id} value={String(d.id)}>
              {d.title}
            </SelectItem>
          ))}
          {parents.length === 0 && (
            <div className="px-2 py-1.5 text-xs text-muted-foreground">
              No deliverables in this project yet
            </div>
          )}
        </SelectContent>
      </Select>

      {!showCreate && (
        <button
          type="button"
          onClick={() => {
            setNewName(hint ?? "");
            setShowCreate(true);
          }}
          className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <Plus className="h-3 w-3" />
          {hint ? `Create "${hint}" as deliverable` : "New deliverable"}
        </button>
      )}

      {showCreate && (
        <div className="flex gap-1">
          <Input
            autoFocus
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Deliverable name"
            className="h-7 text-xs"
            onKeyDown={(e) => {
              if (e.key === "Enter") { e.preventDefault(); void createDeliverable(); }
              if (e.key === "Escape") setShowCreate(false);
            }}
          />
          <Button
            size="sm"
            className="h-7 px-2 text-xs"
            disabled={creating || !newName.trim()}
            onClick={() => void createDeliverable()}
          >
            {creating ? "…" : "Create"}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs"
            onClick={() => setShowCreate(false)}
          >
            ✕
          </Button>
        </div>
      )}
    </div>
  );
}
