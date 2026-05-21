import { useEffect, useRef, useState } from "react";
import { Bot, Send, User, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useProjects } from "@/hooks/useProjects";
import * as api from "@/api/client";
import type { ChatMessage } from "@/api/client";
import { cn } from "@/lib/utils";

interface Message extends ChatMessage {
  id: number;
  contextCount?: number;
}

const SUGGESTIONS = [
  "What's due this week?",
  "Summarise what's blocked",
  "Draft a status update for my open tasks",
  "What have I captured recently?",
];

export function Chat() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [projectId, setProjectId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const nextId = useRef(0);
  const { data: projects = [] } = useProjects();

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const send = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const userMsg: Message = { id: nextId.current++, role: "user", content: trimmed };
    const history = [...messages, userMsg];
    setMessages(history);
    setInput("");
    setLoading(true);

    try {
      const apiMessages: ChatMessage[] = history.map(({ role, content }) => ({ role, content }));
      const res = await api.sendChat(apiMessages, projectId);
      setMessages([
        ...history,
        {
          id: nextId.current++,
          role: "assistant",
          content: res.reply,
          contextCount: res.context_count,
        },
      ]);
    } catch (err) {
      setMessages([
        ...history,
        {
          id: nextId.current++,
          role: "assistant",
          content: `Error: ${(err as Error).message}`,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-6rem)]">
      {/* Header */}
      <div className="flex items-center justify-between pb-4 border-b shrink-0">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Assistant</h1>
          <p className="text-sm text-muted-foreground">
            Ask about your tasks, draft messages, or look things up
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Focus on:</span>
          <Select
            value={projectId === null ? "__all__" : String(projectId)}
            onValueChange={(v) => setProjectId(v === "__all__" ? null : Number(v))}
          >
            <SelectTrigger className="w-40 h-8 text-xs">
              <SelectValue placeholder="All projects" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">All projects</SelectItem>
              {projects.filter((p) => !p.archived).map((p) => (
                <SelectItem key={p.id} value={String(p.id)}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto py-4 space-y-4">
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full gap-6 text-center">
            <div className="rounded-full bg-primary/10 p-4">
              <Bot className="h-8 w-8 text-primary" />
            </div>
            <div>
              <p className="font-medium">What do you need?</p>
              <p className="text-sm text-muted-foreground mt-1">
                Ask about your tasks, get a status summary, or have me draft something.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 max-w-lg w-full">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => void send(s)}
                  className="rounded-lg border bg-card px-3 py-2 text-left text-sm hover:bg-accent transition-colors"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={cn("flex gap-3", msg.role === "user" ? "flex-row-reverse" : "flex-row")}
          >
            <div
              className={cn(
                "shrink-0 flex h-8 w-8 items-center justify-center rounded-full",
                msg.role === "user"
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground",
              )}
            >
              {msg.role === "user" ? (
                <User className="h-4 w-4" />
              ) : (
                <Bot className="h-4 w-4" />
              )}
            </div>
            <div className={cn("max-w-[75%]", msg.role === "user" ? "items-end" : "items-start")}>
              <div
                className={cn(
                  "rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap",
                  msg.role === "user"
                    ? "bg-primary text-primary-foreground rounded-tr-sm"
                    : "bg-card border rounded-tl-sm",
                )}
              >
                {msg.content}
              </div>
              {msg.role === "assistant" && msg.contextCount !== undefined && (
                <p className="mt-1 text-[10px] text-muted-foreground px-1">
                  {msg.contextCount} item{msg.contextCount === 1 ? "" : "s"} in context
                </p>
              )}
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex gap-3">
            <div className="shrink-0 flex h-8 w-8 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <Bot className="h-4 w-4" />
            </div>
            <div className="rounded-2xl rounded-tl-sm bg-card border px-4 py-3">
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="shrink-0 border-t pt-4">
        <div className="flex gap-2 items-end">
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask anything — 'what's due this week?', 'draft a Teams message to Brian about Dashboard 2'…"
            rows={2}
            className="resize-none"
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                void send(input);
              }
            }}
          />
          <Button
            onClick={() => void send(input)}
            disabled={loading || !input.trim()}
            size="icon"
            className="h-10 w-10 shrink-0"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </Button>
        </div>
        <p className="text-[10px] text-muted-foreground mt-1.5">
          Ctrl+Enter to send · Context: {projectId ? projects.find((p) => p.id === projectId)?.name ?? "project" : "all projects"}
        </p>
      </div>
    </div>
  );
}
