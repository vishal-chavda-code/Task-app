import { useState } from "react";
import { Link } from "react-router-dom";
import { Archive, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/use-toast";
import {
  useCreateProject,
  useDeleteProject,
  useProjects,
  useUpdateProject,
} from "@/hooks/useProjects";
import type { Project } from "@/types";

export function Projects() {
  const { data: projects = [] } = useProjects();
  const [editing, setEditing] = useState<Project | "new" | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Projects</h1>
          <p className="text-sm text-muted-foreground">{projects.length} project(s)</p>
        </div>
        <Button onClick={() => setEditing("new")} size="sm">
          <Plus className="mr-1 h-4 w-4" /> New project
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {projects.map((p) => (
          <ProjectCard key={p.id} project={p} onEdit={() => setEditing(p)} />
        ))}
      </div>

      {editing !== null && (
        <ProjectDialog
          project={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function ProjectCard({ project, onEdit }: { project: Project; onEdit: () => void }) {
  const del = useDeleteProject();
  const update = useUpdateProject();
  return (
    <Card className={project.archived ? "opacity-60" : ""}>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <span className="inline-block h-3 w-3 rounded-full" style={{ background: project.color }} />
          <Link to={`/projects/${project.id}`} className="hover:underline">{project.name}</Link>
        </CardTitle>
      </CardHeader>
      <CardContent className="pb-2 text-xs text-muted-foreground">
        {project.archived ? "archived" : "active"}
      </CardContent>
      <CardFooter className="flex gap-1 pt-0">
        <Button variant="ghost" size="sm" onClick={onEdit}>
          <Pencil className="h-3.5 w-3.5" />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() =>
            update.mutate({ id: project.id, archived: !project.archived }, {
              onSuccess: () =>
                toast({ title: project.archived ? "Unarchived" : "Archived" }),
            })
          }
        >
          <Archive className="h-3.5 w-3.5" />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="text-destructive hover:text-destructive ml-auto"
          onClick={async () => {
            if (!window.confirm(`Delete project "${project.name}"? Items in it will be deleted too.`)) return;
            try {
              await del.mutateAsync(project.id);
              toast({ title: "Project deleted" });
            } catch (err) {
              toast({ title: "Delete failed", description: String((err as Error).message ?? err), variant: "destructive" });
            }
          }}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </CardFooter>
    </Card>
  );
}

function ProjectDialog({
  project,
  onClose,
}: {
  project: Project | null;
  onClose: () => void;
}) {
  const [name, setName] = useState(project?.name ?? "");
  const [color, setColor] = useState(project?.color ?? "#5b8def");
  const create = useCreateProject();
  const update = useUpdateProject();
  const isNew = project === null;

  const save = async () => {
    if (!name.trim()) return;
    try {
      if (isNew) {
        await create.mutateAsync({ name: name.trim(), color });
      } else {
        await update.mutateAsync({ id: project.id, name: name.trim(), color });
      }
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
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{isNew ? "New project" : `Edit "${project!.name}"`}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label className="text-xs">Name</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
              onKeyDown={(e) => e.key === "Enter" && save()}
            />
          </div>
          <div>
            <Label className="text-xs">Color</Label>
            <Input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="h-10 w-20 p-1"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={!name.trim()}>{isNew ? "Create" : "Save"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
