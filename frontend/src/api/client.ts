import type {
  GanttTask,
  HealthResponse,
  Item,
  PreviewResponse,
  Project,
  ProposedItem,
} from "@/types";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: {
      ...(init?.body && !(init.body instanceof FormData)
        ? { "Content-Type": "application/json" }
        : {}),
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    let detail = "";
    try {
      const raw = await res.text();
      try {
        const body = JSON.parse(raw);
        detail = typeof body === "string" ? body : body.detail ?? JSON.stringify(body);
      } catch {
        detail = raw;
      }
    } catch { /* body unreadable */ }
    throw new Error(`${res.status} ${res.statusText}${detail ? `: ${detail}` : ""}`);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

// ---------- Health ----------

export const getHealth = () => request<HealthResponse>("/healthz");

// ---------- Projects ----------

export const listProjects = () => request<Project[]>("/projects");

export const createProject = (body: { name: string; color?: string }) =>
  request<Project>("/projects", { method: "POST", body: JSON.stringify(body) });

export const updateProject = (
  id: number,
  body: Partial<{ name: string; color: string; archived: boolean }>,
) => request<Project>(`/projects/${id}`, { method: "PATCH", body: JSON.stringify(body) });

export const deleteProject = (id: number) =>
  request<void>(`/projects/${id}`, { method: "DELETE" });

// ---------- Items ----------

export interface ItemFilters {
  project_id?: number;
  parent_id?: number;
  type?: string;
  status?: string;
  q?: string;
  tag?: string;
  limit?: number;
}

export const listItems = (filters: ItemFilters = {}) => {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") params.set(k, String(v));
  });
  const qs = params.toString();
  return request<Item[]>(`/items${qs ? `?${qs}` : ""}`);
};

export const getItem = (id: number) => request<Item>(`/items/${id}`);

export const updateItem = (id: number, body: Partial<Item>) =>
  request<Item>(`/items/${id}`, { method: "PATCH", body: JSON.stringify(body) });

export const deleteItem = (id: number) =>
  request<void>(`/items/${id}`, { method: "DELETE" });

export const snoozeItem = (id: number, until: string) =>
  request<Item>(`/items/${id}/snooze`, {
    method: "POST",
    body: JSON.stringify({ until }),
  });

export const previewItems = (body: {
  raw_text: string;
  source?: string | null;
  source_meta?: Record<string, unknown> | null;
}) =>
  request<PreviewResponse>("/items/preview", {
    method: "POST",
    body: JSON.stringify(body),
  });

export const confirmItems = (items: ProposedItem[]) =>
  request<Item[]>("/items/confirm", {
    method: "POST",
    body: JSON.stringify({ items }),
  });

// ---------- Ingest ----------

export const ingestMsg = (files: File[], additional_context?: string) => {
  const fd = new FormData();
  files.forEach((f) => fd.append("files", f, f.name));
  if (additional_context && additional_context.trim()) {
    fd.append("additional_context", additional_context);
  }
  return request<PreviewResponse>("/ingest/msg", { method: "POST", body: fd });
};

// ---------- AI Chat ----------

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface BriefResponse {
  briefing: string;
  focus_id: number | null;
  focus_title: string | null;
  context_count: number;
  generated_at: string;
}

export const getBrief = () => request<BriefResponse>("/ai/brief");

export const sendChat = (messages: ChatMessage[], project_id?: number | null) =>
  request<{ reply: string; context_count: number }>("/ai/chat", {
    method: "POST",
    body: JSON.stringify({ messages, project_id: project_id ?? null }),
  });

// ---------- Gantt ----------

export const getGanttData = () =>
  request<{ tasks: GanttTask[] }>("/gantt/data");

export const snapshotGantt = () =>
  request<{ json_path: string; csv_path: string; count: string }>("/gantt/snapshot", {
    method: "POST",
  });
