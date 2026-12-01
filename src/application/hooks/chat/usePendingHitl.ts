import { useQuery } from "@tanstack/react-query";
import { chatApi } from "@/infrastructure/api/chat/chatApi";
import type { ToolCallRow } from "@/domain/entities/chat/toolCall";

/**
 * The thread's pending HITL gates, read from the projection endpoint —
 * the exact ids the backend expects in the decisions payload.
 *
 * Why the parked message's tool_calls are NOT the source: when the gate fires
 * inside a subagent (`task` → inner gated tool), the root ai_message only
 * carries the wrapper `task` call, whose id is NOT a pending gate. The
 * projection (`GET /threads/{id}/hitl/pending`, "subagent gates INCLUDED") is
 * the backend's own validation list — deciding against it can only match.
 */
export function usePendingHitl(threadId: string | undefined) {
  return useQuery<ToolCallRow[]>({
    queryKey: ["hitl-pending", threadId ?? null],
    queryFn: () => chatApi.getPendingHitl(threadId ?? ""),
    enabled: Boolean(threadId),
    refetchOnWindowFocus: true,
  });
}
