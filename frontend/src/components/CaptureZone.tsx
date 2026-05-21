import { useCallback, useRef, useState } from "react";
import { Loader2, Paperclip, Send, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useIngestMsg, usePreviewItems } from "@/hooks/useItems";
import { toast } from "@/components/ui/use-toast";
import type { PreviewResponse } from "@/types";
import { cn } from "@/lib/utils";

export function CaptureZone({ onPreview }: { onPreview: (resp: PreviewResponse) => void }) {
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);

  const preview = usePreviewItems();
  const ingest = useIngestMsg();
  const pending = preview.isPending || ingest.isPending;

  const handleFiles = useCallback((dropped: File[]) => {
    const msgs = dropped.filter((f) => f.name.toLowerCase().endsWith(".msg"));
    if (msgs.length !== dropped.length) {
      toast({
        title: "Only .msg files supported",
        description: "Drag .msg files exported from Outlook.",
      });
    }
    if (msgs.length) setFiles((cur) => [...cur, ...msgs]);
  }, []);

  const submit = async () => {
    try {
      let resp: PreviewResponse;
      if (files.length) {
        resp = await ingest.mutateAsync({ files, additional_context: text });
      } else if (text.trim()) {
        resp = await preview.mutateAsync({ raw_text: text });
      } else {
        return;
      }
      onPreview(resp);
      setText("");
      setFiles([]);
    } catch (err) {
      toast({
        title: "Capture failed",
        description: String((err as Error).message ?? err),
        variant: "destructive",
      });
    }
  };

  return (
    <div
      onDragEnter={(e) => {
        e.preventDefault();
        if (e.dataTransfer.types.includes("Files")) {
          dragDepth.current += 1;
          setDragging(true);
        }
      }}
      onDragLeave={() => {
        dragDepth.current -= 1;
        if (dragDepth.current <= 0) {
          dragDepth.current = 0;
          setDragging(false);
        }
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        dragDepth.current = 0;
        setDragging(false);
        handleFiles(Array.from(e.dataTransfer.files));
      }}
      className={cn(
        "relative rounded-xl border-2 border-dashed bg-card p-4 transition-colors",
        dragging ? "border-primary bg-primary/5" : "border-border",
      )}
    >
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={
          files.length
            ? "Add context — due date, project, anything that should override what's in the email…"
            : "What's on your mind? Paste text, a Teams message, or drop a .msg here. Ctrl+Enter to submit."
        }
        rows={4}
        className="resize-none text-base"
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            void submit();
          }
        }}
      />

      {files.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {files.map((f, i) => (
            <span
              key={i}
              className="inline-flex items-center gap-1 rounded-md border bg-background px-2 py-0.5 text-xs"
            >
              <Paperclip className="h-3 w-3" />
              {f.name}
              <button
                type="button"
                onClick={() => setFiles(files.filter((_, j) => j !== i))}
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
        <span>
          {files.length
            ? `${files.length} email${files.length > 1 ? "s" : ""} attached — typed context overrides email-extracted fields`
            : "Drop .msg files anywhere here · Ctrl/Cmd + Enter to submit"}
        </span>
        <Button
          type="button"
          onClick={() => void submit()}
          disabled={pending || (!text.trim() && files.length === 0)}
          size="sm"
        >
          {pending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Send className="mr-1 h-4 w-4" />}
          Capture
        </Button>
      </div>

      {dragging && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-xl bg-primary/10 backdrop-blur-[1px]">
          <span className="text-sm font-medium text-primary">Drop .msg files</span>
        </div>
      )}
    </div>
  );
}
