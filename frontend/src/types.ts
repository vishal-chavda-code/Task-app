// Mirrors app/schemas.py — keep in sync if the backend schema changes.

export type ItemType = "task" | "note" | "idea" | "reference" | "deliverable";
export type ItemStatus = "open" | "in_progress" | "blocked" | "done" | "archived";
export type ItemPriority = "low" | "medium" | "high" | "urgent";

export const ITEM_TYPES: ItemType[] = ["task", "deliverable", "note", "idea", "reference"];
export const ITEM_STATUSES: ItemStatus[] = ["open", "in_progress", "blocked", "done", "archived"];
export const ITEM_PRIORITIES: ItemPriority[] = ["low", "medium", "high", "urgent"];

export interface Project {
  id: number;
  name: string;
  color: string;
  archived: boolean;
  created_at: string;
}

export interface Item {
  id: number;
  project_id: number | null;
  parent_id: number | null;
  raw_text: string;
  type: ItemType;
  title: string;
  body: string;
  status: ItemStatus;
  priority: ItemPriority | null;
  start_date: string | null;
  due_date: string | null;
  tags: string[];
  source: string | null;
  source_meta: Record<string, unknown> | null;
  snoozed_until: string | null;
  surfaced_at: string | null;
  classification_meta: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

export interface ProposedItem {
  type: ItemType;
  title: string;
  body: string;
  status: ItemStatus;
  priority: ItemPriority | null;
  start_date: string | null;
  due_date: string | null;
  tags: string[];
  source: string | null;
  source_meta: Record<string, unknown> | null;
  project_id: number | null;
  project_hint: string | null;
  parent_id: number | null;
  parent_hint: string | null;
  raw_text: string;
  classification_meta: Record<string, unknown> | null;
  missing_required: string[];
  missing_recommended: string[];
}

export interface PreviewResponse {
  items: ProposedItem[];
  ai_used: boolean;
}

export interface HealthResponse {
  status: string;
  ai_enabled: boolean;
  ai_status: "enabled" | "disabled" | "partial";
}

export interface GanttTask {
  id: string;
  name: string;
  start: string;
  end: string;
  progress: number;
  custom_class: string;
  _color: string;
  _project: string | null;
  _project_id: number | null;
  _parent_id: number | null;
  _type: ItemType;
  _status: ItemStatus;
}
