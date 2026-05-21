import { useMemo, useState } from "react";
import { CaptureZone } from "@/components/CaptureZone";
import { PreviewDialog } from "@/components/PreviewDialog";
import { ItemCard } from "@/components/ItemCard";
import { ItemDrawer } from "@/components/ItemDrawer";
import { useItems } from "@/hooks/useItems";
import { useProjects } from "@/hooks/useProjects";
import type { PreviewResponse } from "@/types";

export function Inbox() {
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [drawerItemId, setDrawerItemId] = useState<number | null>(null);
  const { data: items = [] } = useItems({ limit: 30 });
  const { data: projects = [] } = useProjects();
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Inbox</h1>
        <p className="text-sm text-muted-foreground">
          Capture anything. The classifier files it; you confirm before save.
        </p>
      </div>

      <CaptureZone onPreview={setPreview} />

      <div>
        <div className="text-xs uppercase tracking-wide text-muted-foreground mb-2">
          Recent ({items.length})
        </div>
        <div className="grid gap-2">
          {items.map((it) => (
            <ItemCard
              key={it.id}
              item={it}
              project={it.project_id ? projectMap.get(it.project_id) : null}
              onClick={() => setDrawerItemId(it.id)}
            />
          ))}
          {items.length === 0 && (
            <div className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">
              Nothing yet. Capture something above.
            </div>
          )}
        </div>
      </div>

      <PreviewDialog preview={preview} onClose={() => setPreview(null)} />
      <ItemDrawer itemId={drawerItemId} onClose={() => setDrawerItemId(null)} />
    </div>
  );
}
