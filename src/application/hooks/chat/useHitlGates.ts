import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { chatApi } from "@/infrastructure/api/chat/chatApi";
import { useAgents } from "@/application/hooks/agent/useAgents";
import { deriveHitlGates, filterGatesWithExistingAgents } from "@/domain/entities/chat/hitlGate";

/** Poll the thread list often enough that cron-parked gates appear live. */
const HITL_REFETCH_INTERVAL_MS = 30_000;

/**
 * Pending HITL gates across all threads.
 *
 * Shares the ["threads"] query cache with useThreads (single network entry
 * point) but adds a periodic refetch so freshly parked gates — e.g. from
 * cron runs — surface without a manual reload. Derivation and filtering
 * rules live in the pure domain functions; `data` is always a defined array.
 */
export function useHitlGates() {
  const query = useQuery({
    queryKey: ["threads"],
    queryFn: () => chatApi.listThreads(),
    refetchInterval: HITL_REFETCH_INTERVAL_MS,
  });
  const agentsQuery = useAgents();
  const data = useMemo(
    () => filterGatesWithExistingAgents(deriveHitlGates(query.data ?? []), agentsQuery.data),
    [query.data, agentsQuery.data],
  );
  return { ...query, data };
}
