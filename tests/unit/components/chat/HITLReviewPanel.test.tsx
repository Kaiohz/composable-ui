import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderWithProviders } from "../../../utils/render";
import HITLReviewPanel from "@/application/components/chat/HITLReviewPanel";
import { clearHitlResuming, markHitlResuming } from "@/application/stores/useHitlResumingStore";
import type { ToolCall } from "@/domain/entities/chat/message";
import type { ToolCallRow } from "@/domain/entities/chat/toolCall";

// ─── Mocked useSendMessage (component-level interaction tests) ──────────────
// The component test mocks useSendMessage to control the mutate fn and to
// simulate the error state. The invalidate-key contract is validated separately
// in tests/unit/hooks/chat/useSendMessage.test.tsx against the real hook.
const { mockSendMessageMutate, mockSendMessageState } = vi.hoisted(() => {
  return {
    mockSendMessageMutate: vi.fn(),
    mockSendMessageState: {
      isPending: false,
      isError: false,
      error: null as Error | null,
    },
  };
});

vi.mock("@/application/hooks/chat/useSendMessage", () => ({
  useSendMessage: () => ({
    mutate: mockSendMessageMutate,
    isPending: mockSendMessageState.isPending,
    isError: mockSendMessageState.isError,
    error: mockSendMessageState.error,
  }),
}));

// ─── Mocked usePendingHitl (projection gates read) ───────────────────────────
// Decision ids MUST come from the projection endpoint ("subagent gates
// INCLUDED") whenever it returns pending rows — the parked ai_message only
// carries the wrapper `task` call when the gate fired inside a subagent.
// Default: resolved-empty projection → the legacy message.tool_calls fallback.
const { mockPendingGatesState } = vi.hoisted(() => {
  return {
    mockPendingGatesState: {
      data: [] as ToolCallRow[] | undefined,
      isPending: false,
      isError: false,
    },
  };
});

vi.mock("@/application/hooks/chat/usePendingHitl", () => ({
  usePendingHitl: () => mockPendingGatesState,
}));

// ─── Contract (direct apply — no Submit button) ──────────────────────────────
// The HITLReviewPanel applies decisions IMMEDIATELY:
//   - Single pending tool call: clicking Approve sends the mutation right
//     away; Reject opens the optional reason input and Confirm Reject sends.
//   - Multiple pending tool calls: each click records the decision for that
//     call; the moment EVERY call is decided, ONE mutation fires with
//     `{ decisions: [...] }` covering all of them (the backend requires a
//     decision per pending gate). No Submit step, and no silent
//     default-to-approve for undecided calls.
//   - While a decision for this thread is in flight on ANY surface (shared
//     hitlResuming store), the panel shows a resuming state and disables.
//   - Displays `sendMessage.error` (mapped to a friendly message by the
//     domain hitlGate helper) when the mutation fails.
// The tests assert the PAYLOAD contract (the `decisions` array shape).

function resetMockState() {
  mockSendMessageState.isPending = false;
  mockSendMessageState.isError = false;
  mockSendMessageState.error = null;
}

const singleToolCall: ToolCall[] = [
  {
    id: "tc-1",
    name: "search",
    args: { query: "hello" },
  },
];

const twoToolCalls: ToolCall[] = [
  { id: "tc-a", name: "delete", args: { path: "/tmp/a.txt" } },
  { id: "tc-b", name: "write", args: { path: "/tmp/b.txt", content: "x" } },
];

describe("HITLReviewPanel", () => {
  beforeEach(() => {
    mockSendMessageMutate.mockClear();
    resetMockState();
    clearHitlResuming("thread-123");
    mockPendingGatesState.data = [];
    mockPendingGatesState.isPending = false;
    mockPendingGatesState.isError = false;
  });

  // ─── Multi-tool-call rendering ─────────────────────────────────────────────
  it("renders a decision row for each tool call", () => {
    renderWithProviders(<HITLReviewPanel toolCalls={twoToolCalls} threadId="thread-123" />);

    expect(screen.getByText("delete")).toBeInTheDocument();
    expect(screen.getByText("write")).toBeInTheDocument();
  });

  it("shows validation required text", () => {
    renderWithProviders(<HITLReviewPanel toolCalls={singleToolCall} threadId="thread-123" />);

    expect(screen.getByText(/validation required/i)).toBeInTheDocument();
  });

  it("handles empty tool calls gracefully", () => {
    renderWithProviders(<HITLReviewPanel toolCalls={[]} threadId="thread-123" />);

    expect(screen.getByText("Unknown tool")).toBeInTheDocument();
  });

  // ─── Single tool call: direct apply (no Submit button) ─────────────────────
  it("single tool call: clicking Approve sends the decision immediately", async () => {
    const user = userEvent.setup();

    renderWithProviders(<HITLReviewPanel toolCalls={singleToolCall} threadId="thread-123" />);

    // Open the review surface (existing "Review Data" entry point is kept).
    await user.click(screen.getByRole("button", { name: /review data/i }));

    // One click on Approve applies the decision — no Submit step.
    await user.click(screen.getByRole("button", { name: /approve/i }));

    expect(mockSendMessageMutate).toHaveBeenCalledWith({
      decisions: [{ tool_call_id: "tc-1", action: "approve" }],
    });
  });

  it("never renders a Submit button", async () => {
    const user = userEvent.setup();
    renderWithProviders(<HITLReviewPanel toolCalls={singleToolCall} threadId="thread-123" />);

    await user.click(screen.getByRole("button", { name: /review data/i }));

    expect(screen.queryByRole("button", { name: /submit/i })).not.toBeInTheDocument();
  });

  // ─── Single tool call: reject with reason ──────────────────────────────────
  it("reject with reason sends decisions with the reason", async () => {
    const user = userEvent.setup();

    renderWithProviders(<HITLReviewPanel toolCalls={singleToolCall} threadId="thread-123" />);

    await user.click(screen.getByRole("button", { name: /review data/i }));
    await user.click(screen.getByRole("button", { name: /reject/i }));

    const reasonInput = screen.getByPlaceholderText(/reason for rejection/i);
    await user.type(reasonInput, "Too risky");

    await user.click(screen.getByRole("button", { name: /confirm reject/i }));

    expect(mockSendMessageMutate).toHaveBeenCalledWith({
      decisions: [{ tool_call_id: "tc-1", action: "reject", reason: "Too risky" }],
    });
  });

  it("reject without a reason sends a bare reject decision", async () => {
    const user = userEvent.setup();

    renderWithProviders(<HITLReviewPanel toolCalls={singleToolCall} threadId="thread-123" />);

    await user.click(screen.getByRole("button", { name: /review data/i }));
    await user.click(screen.getByRole("button", { name: /reject/i }));
    await user.click(screen.getByRole("button", { name: /confirm reject/i }));

    expect(mockSendMessageMutate).toHaveBeenCalledWith({
      decisions: [{ tool_call_id: "tc-1", action: "reject" }],
    });
  });

  // ─── Multi tool calls: auto-send once every call is decided ────────────────
  it("multi tool calls: sends all decisions in one mutation once every call is decided", async () => {
    const user = userEvent.setup();

    renderWithProviders(<HITLReviewPanel toolCalls={twoToolCalls} threadId="thread-123" />);

    await user.click(screen.getByRole("button", { name: /review data/i }));

    // First call: approve — one decision recorded, the other still pending.
    await user.click(screen.getByRole("button", { name: /approve.*delete/i }));
    expect(mockSendMessageMutate).not.toHaveBeenCalled();

    // Second call: reject with a reason — recording the last decision
    // auto-sends the full payload (no Submit button).
    await user.click(screen.getByRole("button", { name: /reject.*write/i }));
    const reasonInput = screen.getByPlaceholderText(/reason for rejection/i);
    await user.type(reasonInput, "Unsafe");
    await user.click(screen.getByRole("button", { name: /confirm reject/i }));

    expect(mockSendMessageMutate).toHaveBeenCalledTimes(1);
    expect(mockSendMessageMutate).toHaveBeenCalledWith({
      decisions: [
        { tool_call_id: "tc-a", action: "approve" },
        { tool_call_id: "tc-b", action: "reject", reason: "Unsafe" },
      ],
    });
  });

  it("opening the reject reason input sends nothing — only Confirm Reject decides", async () => {
    const user = userEvent.setup();

    renderWithProviders(<HITLReviewPanel toolCalls={twoToolCalls} threadId="thread-123" />);

    await user.click(screen.getByRole("button", { name: /review data/i }));

    // Reject one call (reason input opens — nothing recorded), approve the
    // other: every call must be decided, but the reject is NOT confirmed
    // yet, so nothing may be sent.
    await user.click(screen.getByRole("button", { name: /reject.*write/i }));
    await user.click(screen.getByRole("button", { name: /approve.*delete/i }));

    expect(mockSendMessageMutate).not.toHaveBeenCalled();
    expect(screen.getByPlaceholderText(/reason for rejection/i)).toBeInTheDocument();

    // The owner confirms the rejection — only now does the mutation fire.
    await user.click(screen.getByRole("button", { name: /confirm reject/i }));

    expect(mockSendMessageMutate).toHaveBeenCalledTimes(1);
    expect(mockSendMessageMutate).toHaveBeenCalledWith({
      decisions: [
        { tool_call_id: "tc-a", action: "approve" },
        { tool_call_id: "tc-b", action: "reject" },
      ],
    });
  });

  it("disables the decision buttons while a decision is in flight", async () => {
    const user = userEvent.setup();
    markHitlResuming("thread-123");

    renderWithProviders(<HITLReviewPanel toolCalls={singleToolCall} threadId="thread-123" />);

    await user.click(screen.getByRole("button", { name: /review data/i }));

    expect(screen.getByRole("button", { name: /approve/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /reject/i })).toBeDisabled();

    clearHitlResuming("thread-123");
  });

  // ─── Error display (no longer silent) ─────────────────────────────────────
  it("displays the mutation error when send fails", () => {
    mockSendMessageState.isError = true;
    mockSendMessageState.error = new Error("boom");

    renderWithProviders(<HITLReviewPanel toolCalls={singleToolCall} threadId="thread-123" />);

    // The error message must be visible somewhere in the panel (not swallowed).
    expect(screen.getByText(/boom/i)).toBeInTheDocument();
  });

  it("translates the already-decided error into a friendly message", () => {
    mockSendMessageState.isError = true;
    mockSendMessageState.error = new Error(
      "HITL resume failed: no pending interrupt to resume (nothing to resume) for thread x.",
    );

    renderWithProviders(<HITLReviewPanel toolCalls={singleToolCall} threadId="thread-123" />);

    expect(screen.getByText(/already decided/i)).toBeInTheDocument();
  });

  it("translates the decided-gates replay 409 into a friendly message", () => {
    mockSendMessageState.isError = true;
    mockSendMessageState.error = new Error(
      "Thread b138e01a-9355-404a-ba53-e7b9b88d0550: none of the tool calls are pending a decision (already decided, or the park predates the tool_calls table).",
    );

    renderWithProviders(<HITLReviewPanel toolCalls={singleToolCall} threadId="thread-123" />);

    // The owner's action WAS recorded server-side — the click raced a running
    // resume (e.g. after a reload, which drops the in-memory resuming lock).
    expect(screen.getByText(/your action was recorded/i)).toBeInTheDocument();
    expect(screen.queryByText(/none of the tool calls/)).not.toBeInTheDocument();
  });

  it("shows the resuming state while a decision from another surface is in flight", () => {
    markHitlResuming("thread-123");

    renderWithProviders(<HITLReviewPanel toolCalls={singleToolCall} threadId="thread-123" />);

    expect(screen.getByText(/resuming/i)).toBeInTheDocument();

    clearHitlResuming("thread-123");
  });

  // ─── Decision ids from the projection endpoint (subagent parks) ────────────
  // Subagent park contract: the parked ai_message carries only the wrapper
  // `task` call, while the projection holds the INNER pending gates. The
  // endpoint rows win — the wrapper id must never be sent to the backend.
  const wrapperOnlyToolCalls: ToolCall[] = [
    { id: "call-wrapper-task", name: "task", args: { description: "DELETE the 3 lists" } },
  ];

  it("decides on the projection ids when the endpoint returns pending gates", async () => {
    const user = userEvent.setup();
    mockPendingGatesState.data = [
      projectionRow("call-inner-1", "delete_list", { list_id: "l-1" }),
      projectionRow("call-inner-2", "delete_list", { list_id: "l-2" }),
    ];

    renderWithProviders(<HITLReviewPanel toolCalls={wrapperOnlyToolCalls} threadId="thread-123" />);

    // The gated calls visible to the owner are the PROJECTION rows.
    await user.click(screen.getByRole("button", { name: /review data/i }));
    expect(screen.getAllByText("delete_list").length).toBeGreaterThan(0);

    const approveButtons = screen.getAllByRole("button", { name: /approve delete_list/i });
    await user.click(approveButtons[0]);
    await user.click(approveButtons[1]);

    expect(mockSendMessageMutate).toHaveBeenCalledWith({
      decisions: [
        { tool_call_id: "call-inner-1", action: "approve" },
        { tool_call_id: "call-inner-2", action: "approve" },
      ],
    });
    expect(mockSendMessageMutate).not.toHaveBeenCalledWith({
      decisions: expect.arrayContaining([
        expect.objectContaining({ tool_call_id: "call-wrapper-task" }),
      ]),
    });
  });

  it("falls back to the parked message tool calls when the projection has no rows (legacy park)", async () => {
    const user = userEvent.setup();
    mockPendingGatesState.data = [];

    renderWithProviders(<HITLReviewPanel toolCalls={singleToolCall} threadId="thread-123" />);

    await user.click(screen.getByRole("button", { name: /review data/i }));
    await user.click(screen.getByRole("button", { name: /approve/i }));

    expect(mockSendMessageMutate).toHaveBeenCalledWith({
      decisions: [{ tool_call_id: "tc-1", action: "approve" }],
    });
  });

  it("falls back to the parked message tool calls when the projection read fails", async () => {
    const user = userEvent.setup();
    mockPendingGatesState.data = undefined;
    mockPendingGatesState.isError = true;

    renderWithProviders(<HITLReviewPanel toolCalls={singleToolCall} threadId="thread-123" />);

    await user.click(screen.getByRole("button", { name: /review data/i }));
    await user.click(screen.getByRole("button", { name: /approve/i }));

    expect(mockSendMessageMutate).toHaveBeenCalledWith({
      decisions: [{ tool_call_id: "tc-1", action: "approve" }],
    });
  });

  it("locks the decisions while the projection read is in flight", async () => {
    const user = userEvent.setup();
    mockPendingGatesState.data = undefined;
    mockPendingGatesState.isPending = true;

    renderWithProviders(<HITLReviewPanel toolCalls={singleToolCall} threadId="thread-123" />);

    await user.click(screen.getByRole("button", { name: /review data/i }));
    // Buttons wait for the definitive ids — no decision may leave the panel
    // before the projection read settles.
    expect(screen.getByRole("button", { name: /approve/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /reject/i })).toBeDisabled();
  });
});

function projectionRow(id: string, name: string, args: Record<string, unknown>): ToolCallRow {
  return {
    id,
    thread_id: "thread-123",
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
