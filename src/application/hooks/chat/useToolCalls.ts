import { useQuery } from "@tanstack/react-query";
import { chatApi } from "@/infrastructure/api/chat/chatApi";
import type { ToolCallRow } from "@/domain/entities/chat/toolCall";

/**
 * The runtime tool-call rows of a thread, optionally filtered to one turn —
 * the "Tools (N)" group fetches them lazily when the user expands it.
 */
export function useToolCalls(threadId: string | undefined, turnId?: string | null, enabled = true) {
  return useQuery<ToolCallRow[]>({
    queryKey: ["tool-calls", threadId, turnId ?? null],
    queryFn: () =>
      chatApi.listToolCalls(
        threadId ?? "",
        turnId ? { turn_id: turnId, limit: 500 } : { limit: 500 },
      ),
    enabled: Boolean(threadId) && enabled,
    refetchOnWindowFocus: false,
  });
}
