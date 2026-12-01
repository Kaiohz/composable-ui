import { useMutation, useQueryClient } from "@tanstack/react-query";
import { chatApi } from "@/infrastructure/api/chat/chatApi";
import { clearHitlResuming, markHitlResuming } from "@/application/stores/useHitlResumingStore";
import type { ChatRequest } from "@/domain/entities/chat/chatRequest";

/**
 * Send a chat turn (message or HITL decisions) to a thread.
 *
 * HITL decisions get three extra behaviors, owned here because they belong to
 * the POST itself rather than to any single caller:
 *   - while the POST is in flight the thread is marked in the shared
 *     hitlResuming store — the POST holds until the whole resumed turn
 *     finishes (minutes) and a second decision from any surface would fail
 *     with "no pending interrupt";
 *   - on success the ["threads"] cache is invalidated so the /hitl inbox
 *     drops the decided card immediately instead of waiting for its 30s poll,
 *     and the ["hitl-pending", threadId] projection refetches so every
 *     decision surface unlocks against the settled gate list.
 */
export function useSendMessage(threadId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (request: ChatRequest) => {
      if (!threadId) throw new Error("Cannot send message without an active thread");
      return chatApi.sendMessage(threadId, request);
    },
    onMutate: (request) => {
      if (threadId && request.decisions) {
        markHitlResuming(threadId);
      }
    },
    onSuccess: async (_message, request) => {
      if (!threadId) return;
      // Awaited on purpose: TanStack awaits onSuccess before onSettled, so
      // the resuming lock outlives the ["threads"] refetch and the decided
      // card is already gone when the surfaces unlock.
      await queryClient.invalidateQueries({ queryKey: ["history", threadId] });
      if (request.decisions) {
        await queryClient.invalidateQueries({ queryKey: ["threads"] });
        // Drop the projection's now-decided rows so every surface unlocks
        // with the next tick instead of showing a stale gate list.
        await queryClient.invalidateQueries({ queryKey: ["hitl-pending", threadId] });
      }
    },
    onSettled: (_message, _error, request) => {
      if (threadId && request.decisions) {
        clearHitlResuming(threadId);
      }
    },
  });
}
