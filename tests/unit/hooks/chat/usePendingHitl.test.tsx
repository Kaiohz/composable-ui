/**
 * Spec: hitl-gate-id-mismatch — the pending-gates projection read.
 *
 * usePendingHitl exposes the thread's pending HITL gates from the projection
 * endpoint (GET /threads/{id}/hitl/pending "subagent gates INCLUDED"). The
 * parked ai_message only carries the wrapper `task` tool call when the gate
 * fired inside a subagent, so decision ids MUST come from this endpoint, not
 * from message.tool_calls.
 *
 * chatApi is mocked at the adapter boundary (repo hook-test convention); the
 * consuming surfaces are covered by the HITLReviewPanel / HitlGateCard tests.
 */
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { vi, describe, it, expect, beforeEach } from "vitest";
import { usePendingHitl } from "@/application/hooks/chat/usePendingHitl";
import { chatApi } from "@/infrastructure/api/chat/chatApi";
import type { ToolCallRow } from "@/domain/entities/chat/toolCall";
import type { ReactNode } from "react";

vi.mock("@/infrastructure/api/chat/chatApi", () => ({
  chatApi: {
    getPendingHitl: vi.fn(),
  },
}));

const pendingRows: ToolCallRow[] = [
  {
    id: "call-44bcf06024824275a561accb",
    thread_id: "thread-123",
    turn_id: "turn-1",
    name: "delete_list",
    args: { list_id: "l-1" },
    status: "pending",
    source: "campaign-launcher",
    result_summary: null,
    result_event_id: null,
    error: null,
    created_at: "2026-12-01T16:56:18Z",
    decided_at: null,
  },
  {
    id: "call-8140e134822c4160bd468487",
    thread_id: "thread-123",
    turn_id: "turn-1",
    name: "delete_list",
    args: { list_id: "l-2" },
    status: "pending",
    source: "campaign-launcher",
    result_summary: null,
    result_event_id: null,
    error: null,
    created_at: "2026-12-01T16:56:18Z",
    decided_at: null,
  },
];

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

describe("usePendingHitl", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("fetches the pending gates from chatApi.getPendingHitl", async () => {
    vi.mocked(chatApi.getPendingHitl).mockResolvedValue(pendingRows);

    const { result } = renderHook(() => usePendingHitl("thread-123"), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(pendingRows);
    expect(chatApi.getPendingHitl).toHaveBeenCalledOnce();
    expect(chatApi.getPendingHitl).toHaveBeenCalledWith("thread-123");
  });

  it("returns an error state when the endpoint fails", async () => {
    vi.mocked(chatApi.getPendingHitl).mockRejectedValue(new Error("Network error"));

    const { result } = renderHook(() => usePendingHitl("thread-123"), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.message).toBe("Network error");
  });

  it("is disabled without a thread id", () => {
    const { result } = renderHook(() => usePendingHitl(undefined), {
      wrapper: createWrapper(),
    });

    expect(result.current.fetchStatus).toBe("idle");
    expect(chatApi.getPendingHitl).not.toHaveBeenCalled();
  });
});
