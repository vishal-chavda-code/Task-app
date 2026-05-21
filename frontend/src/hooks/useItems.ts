import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "@/api/client";
import type { Item, ProposedItem } from "@/types";

export const itemsKey = (filters?: api.ItemFilters) =>
  ["items", filters ?? {}] as const;

export function useItems(filters?: api.ItemFilters) {
  return useQuery({
    queryKey: itemsKey(filters),
    queryFn: () => api.listItems(filters),
  });
}

export function useItem(id: number | null) {
  return useQuery({
    queryKey: ["items", "detail", id],
    queryFn: () => api.getItem(id as number),
    enabled: id !== null,
  });
}

function invalidateItemQueries(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: ["items"] });
  qc.invalidateQueries({ queryKey: ["gantt"] });
}

export function useUpdateItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...patch }: { id: number } & Partial<Item>) => api.updateItem(id, patch),
    onSuccess: () => invalidateItemQueries(qc),
  });
}

export function useDeleteItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.deleteItem,
    onSuccess: () => invalidateItemQueries(qc),
  });
}

export function useSnoozeItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, until }: { id: number; until: string }) => api.snoozeItem(id, until),
    onSuccess: () => invalidateItemQueries(qc),
  });
}

export function useConfirmItems() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (items: ProposedItem[]) => api.confirmItems(items),
    onSuccess: () => invalidateItemQueries(qc),
  });
}

export function usePreviewItems() {
  return useMutation({
    mutationFn: (body: { raw_text: string; source?: string | null }) => api.previewItems(body),
  });
}

export function useIngestMsg() {
  return useMutation({
    mutationFn: ({ files, additional_context }: { files: File[]; additional_context?: string }) =>
      api.ingestMsg(files, additional_context),
  });
}
