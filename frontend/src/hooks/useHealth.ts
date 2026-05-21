import { useQuery } from "@tanstack/react-query";
import * as api from "@/api/client";

export function useHealth() {
  return useQuery({
    queryKey: ["healthz"],
    queryFn: api.getHealth,
    staleTime: 60_000,
  });
}
