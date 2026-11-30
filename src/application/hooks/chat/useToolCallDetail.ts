import { useQuery } from "@tanstack/react-query";
import { chatApi } from "@/infrastructure/api/chat/chatApi";
import type { ToolCallRow } from "@/domain/entities/chat/toolCall";

export type ToolCallDetail = ToolCallRow & { result?: string | null };

/**
 * One tool call row with its FULL result — fetched lazily (the click on the
 * grouped row), never on thread load.
 */
export function useToolCallDetail(threadId: string | undefined, toolCallId: string | null) {
  return useQuery<ToolCallDetail>({
    queryKey: ["tool-call", threadId, toolCallId],
    queryFn: () => chatApi.getToolCall(threadId ?? "", toolCallId ?? "", true),
    enabled: Boolean(threadId) && Boolean(toolCallId),
    refetchOnWindowFocus: false,
  });
}
