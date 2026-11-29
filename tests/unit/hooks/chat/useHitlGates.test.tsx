/**
 * Spec: hitl-inbox.md — derivation contract
 * Hook contract:
 *   @/application/hooks/chat/useHitlGates → derives pending HITL gates from
 *   the shared ["threads"] query (same key as useThreads, plus a periodic
 *   refetch so cron-parked gates appear without a manual reload).
 *
 * Derivation rules (business rules live in the pure domain function
 * deriveHitlGates — the hook only orchestrates):
 *   - A thread is a pending gate when its LAST message is an AI message with
 *     status "awaiting_hitl" carrying at least one tool call.
 *   - Threads whose last message is completed are NOT gates.
 *   - Threads parked awaiting_hitl WITHOUT tool calls are NOT gates.
 *   - Threads whose last message is human (turn resumed/running) are NOT gates.
 *   - Gates are sorted by parked timestamp, newest first.
 *
 * Step-1 (Red): the hook and the domain function do not exist yet.
 */
import { waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useHitlGates } from "@/application/hooks/chat/useHitlGates";
import { createThread, createMessage } from "../../../fixtures/external";
import { MessageRole, MessageStatus } from "@/domain/entities/chat/message";
import type { Thread } from "@/domain/entities/chat/thread";

// The chatApi adapter is the outbound boundary — mocked at the module level
// (repo convention from useThreads.test.tsx).
vi.mock("@/infrastructure/api/chat/chatApi", () => ({
  chatApi: {
    listThreads: vi.fn(),
  },
}));

// The agentApi adapter is the outbound boundary for the agents catalog —
// the inbox filters out gates whose agent no longer exists.
vi.mock("@/infrastructure/api/agent/agentApi", () => ({
  agentApi: {
    listAgents: vi.fn(),
  },
}));

import { chatApi } from "@/infrastructure/api/chat/chatApi";
import { agentApi } from "@/infrastructure/api/agent/agentApi";

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

const awaitingMessage = createMessage({
  role: MessageRole.AI,
  status: MessageStatus.AWAITING_HITL,
  timestamp: "2026-11-29T10:12:42Z",
  tool_calls: [{ id: "tc-1", name: "add_contacts_to_list_bulk", args: { listId: "l-1" } }],
});

const completedMessage = createMessage({
  role: MessageRole.AI,
  status: MessageStatus.COMPLETED,
  timestamp: "2026-11-29T10:00:00Z",
});

describe("useHitlGates — derivation contract", () => {
  beforeEach(() => {
    vi.mocked(chatApi.listThreads).mockReset();
    vi.mocked(agentApi.listAgents).mockReset();
  });

  it("derives a gate for a thread whose last message is awaiting_hitl with tool calls", async () => {
    const threads: Thread[] = [
      createThread({
        id: "t-gated",
        agent_name: "prospection-orchestrator",
        source: "cron",
        messages: [completedMessage, awaitingMessage],
      }),
    ];
    vi.mocked(chatApi.listThreads).mockResolvedValue(threads);

    const { result } = renderHook(() => useHitlGates(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.data).toHaveLength(1));
    const gate = result.current.data[0];
    expect(gate.threadId).toBe("t-gated");
    expect(gate.agentName).toBe("prospection-orchestrator");
    expect(gate.source).toBe("cron");
    expect(gate.parkedAt).toBe("2026-11-29T10:12:42Z");
    expect(gate.toolCalls).toEqual([
      { id: "tc-1", name: "add_contacts_to_list_bulk", args: { listId: "l-1" } },
    ]);
  });

  it("ignores threads whose last message is completed", async () => {
    const threads: Thread[] = [
      createThread({ id: "t-done", messages: [awaitingMessage, completedMessage] }),
    ];
    vi.mocked(chatApi.listThreads).mockResolvedValue(threads);

    const { result } = renderHook(() => useHitlGates(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toHaveLength(0);
  });

  it("ignores awaiting_hitl threads without tool calls", async () => {
    const threads: Thread[] = [
      createThread({
        id: "t-empty-calls",
        messages: [
          createMessage({
            role: MessageRole.AI,
            status: MessageStatus.AWAITING_HITL,
            tool_calls: null,
          }),
        ],
      }),
    ];
    vi.mocked(chatApi.listThreads).mockResolvedValue(threads);

    const { result } = renderHook(() => useHitlGates(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toHaveLength(0);
  });

  it("ignores threads whose last message is human (resumed turn)", async () => {
    const threads: Thread[] = [
      createThread({
        id: "t-resumed",
        messages: [
          awaitingMessage,
          createMessage({ role: MessageRole.HUMAN, content: "go", status: null, tool_calls: null }),
        ],
      }),
    ];
    vi.mocked(chatApi.listThreads).mockResolvedValue(threads);

    const { result } = renderHook(() => useHitlGates(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toHaveLength(0);
  });

  it("sorts gates newest first by parked timestamp", async () => {
    const older = createMessage({
      role: MessageRole.AI,
      status: MessageStatus.AWAITING_HITL,
      timestamp: "2026-11-28T09:00:00Z",
      tool_calls: [{ id: "tc-old", name: "update_campaign_steps", args: {} }],
    });
    const threads: Thread[] = [
      createThread({ id: "t-old", messages: [older] }),
      createThread({ id: "t-new", messages: [awaitingMessage] }),
    ];
    vi.mocked(chatApi.listThreads).mockResolvedValue(threads);

    const { result } = renderHook(() => useHitlGates(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.data).toHaveLength(2));
    expect(result.current.data.map((g) => g.threadId)).toEqual(["t-new", "t-old"]);
  });

  it("returns an empty gate list while threads data is loading", () => {
    vi.mocked(chatApi.listThreads).mockReturnValue(new Promise(() => {}));

    const { result } = renderHook(() => useHitlGates(), { wrapper: createWrapper() });

    expect(result.current.isLoading).toBe(true);
    expect(result.current.data).toHaveLength(0);
  });

  it("excludes gates whose agent no longer exists in the catalog", async () => {
    const threads: Thread[] = [
      createThread({
        id: "t-live-agent",
        agent_name: "prospection-orchestrator",
        messages: [awaitingMessage],
      }),
      createThread({
        id: "t-deleted-agent",
        agent_name: "data-gouv",
        messages: [awaitingMessage],
      }),
    ];
    vi.mocked(chatApi.listThreads).mockResolvedValue(threads);
    vi.mocked(agentApi.listAgents).mockResolvedValue([
      { name: "prospection-orchestrator" },
    ] as Awaited<ReturnType<typeof agentApi.listAgents>>);

    const { result } = renderHook(() => useHitlGates(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.data).toHaveLength(1));
    expect(result.current.data.map((g) => g.threadId)).toEqual(["t-live-agent"]);
  });

  it("keeps every gate visible while the agents catalog has not loaded (fail-open)", async () => {
    const threads: Thread[] = [
      createThread({ id: "t-unknown-yet", agent_name: "data-gouv", messages: [awaitingMessage] }),
    ];
    vi.mocked(chatApi.listThreads).mockResolvedValue(threads);
    vi.mocked(agentApi.listAgents).mockReturnValue(new Promise(() => {}));

    const { result } = renderHook(() => useHitlGates(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.data).toHaveLength(1));
    expect(result.current.data[0].threadId).toBe("t-unknown-yet");
  });

  it("keeps every gate visible when the agents catalog query fails (fail-open)", async () => {
    const threads: Thread[] = [
      createThread({ id: "t-catalog-down", agent_name: "data-gouv", messages: [awaitingMessage] }),
    ];
    vi.mocked(chatApi.listThreads).mockResolvedValue(threads);
    vi.mocked(agentApi.listAgents).mockRejectedValue(new Error("catalog down"));

    const { result } = renderHook(() => useHitlGates(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.data).toHaveLength(1));
    expect(result.current.data[0].threadId).toBe("t-catalog-down");
  });

  it("shows no gates when the catalog is loaded but empty", async () => {
    const threads: Thread[] = [
      createThread({ id: "t-no-agents", agent_name: "data-gouv", messages: [awaitingMessage] }),
    ];
    vi.mocked(chatApi.listThreads).mockResolvedValue(threads);
    vi.mocked(agentApi.listAgents).mockResolvedValue([]);

    const { result } = renderHook(() => useHitlGates(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toHaveLength(0);
  });
});
