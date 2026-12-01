/**
 * Spec: hitl-inbox.md — gate card contract
 * HitlGateCard renders ONE pending gate (a thread parked awaiting_hitl) with:
 *   - agent name, thread source badge (chat/cron/mcp), parked timestamp,
 *     short thread id and the gated tool name(s);
 *   - an expandable JSON args preview per tool call;
 *   - inline Approve (single decision submit covering ALL tool calls) and
 *     Reject with an optional reason, via the existing useSendMessage
 *     { decisions } mechanism — same payload contract as HITLReviewPanel;
 *   - an "Open thread" link to /chat/:threadId for full context;
 *   - the mutation error message when the submit fails.
 *
 * useSendMessage is mocked (component-level interaction test); its invalidate
 * contract is validated in tests/unit/hooks/chat/useSendMessage.test.tsx.
 *
 * Step-1 (Red): the component does not exist yet.
 */
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderWithProviders } from "../../../utils/render";
import HitlGateCard from "@/application/components/hitl/HitlGateCard";
import { clearHitlResuming, markHitlResuming } from "@/application/stores/useHitlResumingStore";
import type { HitlGate } from "@/domain/entities/chat/hitlGate";
import type { ToolCallRow } from "@/domain/entities/chat/toolCall";

const { mockSendMessageMutate, mockSendMessageState } = vi.hoisted(() => ({
  mockSendMessageMutate: vi.fn(),
  mockSendMessageState: {
    isPending: false,
    isError: false,
    error: null as Error | null,
  },
}));

vi.mock("@/application/hooks/chat/useSendMessage", () => ({
  useSendMessage: () => ({
    mutate: mockSendMessageMutate,
    isPending: mockSendMessageState.isPending,
    isError: mockSendMessageState.isError,
    error: mockSendMessageState.error,
  }),
}));

// ─── Mocked usePendingHitl (projection gates read) ───────────────────────────
// The card's decision ids must come from the projection endpoint whenever it
// returns rows (subagent parks: the parked message only wraps the `task` call).
// Default: resolved-empty projection → the gate.toolCalls fallback.
const { mockPendingGatesState } = vi.hoisted(() => ({
  mockPendingGatesState: {
    data: [] as ToolCallRow[] | undefined,
    isPending: false,
    isError: false,
  },
}));

vi.mock("@/application/hooks/chat/usePendingHitl", () => ({
  usePendingHitl: () => mockPendingGatesState,
}));

const singleGate: HitlGate = {
  threadId: "thread-abc-123",
  agentName: "prospection-orchestrator",
  source: "cron",
  parkedAt: "2026-11-29T10:12:42Z",
  toolCalls: [
    {
      id: "tc-1",
      name: "add_contacts_to_list_bulk",
      args: { listId: "l-1", contacts: [{ email: "a@b.c" }] },
    },
  ],
};

const multiGate: HitlGate = {
  ...singleGate,
  threadId: "thread-multi-456",
  source: "mcp",
  toolCalls: [
    { id: "tc-a", name: "update_campaign_steps", args: { campaignId: "c-1" } },
    { id: "tc-b", name: "start_campaign", args: { campaignId: "c-1" } },
  ],
};

describe("HitlGateCard", () => {
  beforeEach(() => {
    mockSendMessageMutate.mockClear();
    mockSendMessageState.isPending = false;
    mockSendMessageState.isError = false;
    mockSendMessageState.error = null;
    clearHitlResuming("thread-abc-123");
    mockPendingGatesState.data = [];
    mockPendingGatesState.isPending = false;
    mockPendingGatesState.isError = false;
  });

  it("renders the agent name, gated tool names and the source badge", () => {
    renderWithProviders(<HitlGateCard gate={multiGate} />);

    expect(screen.getByText("prospection-orchestrator")).toBeInTheDocument();
    expect(screen.getByText("update_campaign_steps")).toBeInTheDocument();
    expect(screen.getByText("start_campaign")).toBeInTheDocument();
    expect(screen.getByText("mcp")).toBeInTheDocument();
  });

  it("shows the args JSON of each tool call after expanding the preview", async () => {
    const user = userEvent.setup();
    renderWithProviders(<HitlGateCard gate={singleGate} />);

    const toggle = screen.getByRole("button", { name: /review data/i });
    await user.click(toggle);

    expect(screen.getByText(/"listId": "l-1"/)).toBeInTheDocument();
  });

  it("offers an Open thread link pointing to the chat view", () => {
    renderWithProviders(<HitlGateCard gate={singleGate} />);

    const link = screen.getByRole("link", { name: /open thread/i });
    expect(link).toHaveAttribute("href", "/chat/thread-abc-123");
  });

  it("submits ONE approve decision per tool call on Approve", async () => {
    const user = userEvent.setup();
    renderWithProviders(<HitlGateCard gate={multiGate} />);

    await user.click(screen.getByRole("button", { name: /approve/i }));

    expect(mockSendMessageMutate).toHaveBeenCalledTimes(1);
    // Payload contract = first mutate argument; the second carries mutation
    // options (cache invalidation) and is covered by the hook's own spec.
    const [payload] = mockSendMessageMutate.mock.calls[0];
    expect(payload).toEqual({
      decisions: [
        { tool_call_id: "tc-a", action: "approve" },
        { tool_call_id: "tc-b", action: "approve" },
      ],
    });
  });

  it("submits reject decisions with the optional reason on Confirm Reject", async () => {
    const user = userEvent.setup();
    renderWithProviders(<HitlGateCard gate={multiGate} />);

    await user.click(screen.getByRole("button", { name: /reject/i }));
    const reason = screen.getByPlaceholderText(/reason for rejection/i);
    await user.type(reason, "not yet");
    await user.click(screen.getByRole("button", { name: /confirm reject/i }));

    const [payload] = mockSendMessageMutate.mock.calls[0];
    expect(payload).toEqual({
      decisions: [
        { tool_call_id: "tc-a", action: "reject", reason: "not yet" },
        { tool_call_id: "tc-b", action: "reject", reason: "not yet" },
      ],
    });
  });

  it("disables the action buttons while the decision submit is pending", () => {
    mockSendMessageState.isPending = true;
    renderWithProviders(<HitlGateCard gate={singleGate} />);

    expect(screen.getByRole("button", { name: /approve/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /reject/i })).toBeDisabled();
  });

  it("displays the mutation error message when the submit fails", () => {
    mockSendMessageState.isError = true;
    mockSendMessageState.error = new Error("boom");
    renderWithProviders(<HitlGateCard gate={singleGate} />);

    expect(screen.getByText(/boom/)).toBeInTheDocument();
  });

  it("translates the already-decided error into a friendly message", () => {
    mockSendMessageState.isError = true;
    mockSendMessageState.error = new Error(
      "HITL resume failed: no pending interrupt to resume (nothing to resume) for thread x.",
    );
    renderWithProviders(<HitlGateCard gate={singleGate} />);

    expect(screen.getByText(/already decided/i)).toBeInTheDocument();
    expect(screen.queryByText(/no pending interrupt/)).not.toBeInTheDocument();
  });

  it("translates the deleted-agent error into a friendly message", () => {
    mockSendMessageState.isError = true;
    mockSendMessageState.error = new Error(
      "Agent not found: Agent config not found in store: data-gouv",
    );
    renderWithProviders(<HitlGateCard gate={singleGate} />);

    expect(screen.getByText(/no longer exists/i)).toBeInTheDocument();
  });

  it("locks the card while a decision for the thread is in flight on any surface", () => {
    // The mark is owned by the real useSendMessage hook (covered in its own
    // spec); the card renders the shared state and refuses a second decision.
    markHitlResuming("thread-abc-123");
    renderWithProviders(<HitlGateCard gate={singleGate} />);

    expect(screen.getByText(/resuming/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /approve/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /reject/i })).toBeDisabled();

    clearHitlResuming("thread-abc-123");
  });

  // ─── Decision ids from the projection endpoint (subagent parks) ────────────
  it("submits the projection ids when the endpoint returns pending gates", async () => {
    const user = userEvent.setup();
    // Subagent park: the gate (derived from the parked message) only wraps the
    // `task` call; the projection holds the INNER pending gates.
    const wrapperGate: HitlGate = {
      ...singleGate,
      toolCalls: [{ id: "call-wrapper-task", name: "task", args: { description: "x" } }],
    };
    mockPendingGatesState.data = [
      projectionRow("call-inner-1", "delete_list", { list_id: "l-1" }),
      projectionRow("call-inner-2", "delete_list", { list_id: "l-2" }),
    ];

    renderWithProviders(<HitlGateCard gate={wrapperGate} />);

    await user.click(screen.getByRole("button", { name: /approve/i }));

    const [payload] = mockSendMessageMutate.mock.calls[0];
    expect(payload).toEqual({
      decisions: [
        { tool_call_id: "call-inner-1", action: "approve" },
        { tool_call_id: "call-inner-2", action: "approve" },
      ],
    });
  });

  it("falls back to the gate tool calls when the projection has no rows (legacy park)", async () => {
    const user = userEvent.setup();
    mockPendingGatesState.data = [];

    renderWithProviders(<HitlGateCard gate={multiGate} />);

    await user.click(screen.getByRole("button", { name: /approve/i }));

    const [payload] = mockSendMessageMutate.mock.calls[0];
    expect(payload).toEqual({
      decisions: [
        { tool_call_id: "tc-a", action: "approve" },
        { tool_call_id: "tc-b", action: "approve" },
      ],
    });
  });

  it("falls back to the gate tool calls when the projection read fails", async () => {
    const user = userEvent.setup();
    mockPendingGatesState.data = undefined;
    mockPendingGatesState.isError = true;

    renderWithProviders(<HitlGateCard gate={singleGate} />);

    await user.click(screen.getByRole("button", { name: /approve/i }));

    const [payload] = mockSendMessageMutate.mock.calls[0];
    expect(payload).toEqual({ decisions: [{ tool_call_id: "tc-1", action: "approve" }] });
  });

  it("locks the card while the projection read is in flight", () => {
    mockPendingGatesState.data = undefined;
    mockPendingGatesState.isPending = true;

    renderWithProviders(<HitlGateCard gate={singleGate} />);

    expect(screen.getByRole("button", { name: /approve/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /reject/i })).toBeDisabled();
  });
});

function projectionRow(id: string, name: string, args: Record<string, unknown>): ToolCallRow {
  return {
    id,
    thread_id: "thread-abc-123",
    turn_id: "turn-1",
    name,
    args,
    status: "pending",
    source: "campaign-launcher",
    result_summary: null,
    result_event_id: null,
    error: null,
    created_at: "2026-12-01T16:56:18Z",
    decided_at: null,
  };
}
