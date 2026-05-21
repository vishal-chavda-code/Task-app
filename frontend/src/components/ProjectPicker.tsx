import { useState } from "react";
import { Plus } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCreateProject, useProjects } from "@/hooks/useProjects";

interface Props {
  value: number | null;
  onChange: (id: number | null) => void;
  hint?: string | null;
  className?: string;
}

const NONE = "__none__";
const NEW = "__new__";

export function ProjectPicker({ value, onChange, hint }: Props) {
  const { data: projects = [] } = useProjects();
  const create = useCreateProject();
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState(hint ?? "");

  if (creating) {
    return (
      <div className="flex gap-2">
        <Input
          autoFocus
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Project name"
          onKeyDown={async (e) => {
            if (e.key === "Enter" && newName.trim()) {
              const p = await create.mutateAsync({ name: newName.trim() });
              onChange(p.id);
              setCreating(false);
            }
            if (e.key === "Escape") setCreating(false);
          }}
        />
        <Button
          type="button"
          onClick={async () => {
            if (!newName.trim()) return;
            const p = await create.mutateAsync({ name: newName.trim() });
            onChange(p.id);
            setCreating(false);
          }}
          size="sm"
        >
          Create
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => setCreating(false)}>
          Cancel
        </Button>
      </div>
    );
  }

  return (
    <Select
      value={value === null ? NONE : String(value)}
      onValueChange={(v) => {
        if (v === NEW) {
          setCreating(true);
          return;
        }
        onChange(v === NONE ? null : Number(v));
      }}
    >
      <SelectTrigger>
        <SelectValue placeholder="No project" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>No project</SelectItem>
        {projects.map((p) => (
          <SelectItem key={p.id} value={String(p.id)}>
            <span
              className="inline-block h-2 w-2 rounded-full mr-2 align-middle"
              style={{ background: p.color }}
            />
            {p.name}
            {p.archived ? " (archived)" : ""}
          </SelectItem>
        ))}
        <SelectItem value={NEW}>
          <span className="inline-flex items-center gap-1">
            <Plus className="h-3 w-3" /> Create new{hint ? ` "${hint}"` : ""}
          </span>
        </SelectItem>
      </SelectContent>
    </Select>
  );
}
