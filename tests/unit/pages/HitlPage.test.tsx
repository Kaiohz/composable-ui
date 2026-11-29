/**
 * Spec: hitl-inbox.md — page contract (/hitl)
 *  - Agents-page style: AppShell, header description, count badge
 *    ("N pending approvals").
 *  - One HitlGateCard per pending gate, inside a grid.
 *  - Empty state when no thread is awaiting approval.
 *  - Loading and error states surface clearly.
 *
 * Hook contract Step 2 must implement (repo page-test convention):
 *   @/application/hooks/chat/useHitlGates → { data: HitlGate[], isLoading,
 *   isError, error, refetch } (periodic refetch handled inside the hook).
 *
 * useHitlGates is mocked here (page-level contract test); its derivation
 * rules are validated in tests/unit/hooks/chat/useHitlGates.test.tsx.
 *
 * Step-1 (Red): the page does not exist yet.
 */
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderWithProviders } from "../../utils/render";
import HitlPage from "@/application/pages/HitlPage";
import type { HitlGate } from "@/domain/entities/chat/hitlGate";

const { gatesState, sendMessageMutate } = vi.hoisted(() => ({
  gatesState: {
    data: undefined as HitlGate[] | undefined,
    isLoading: false,
    isError: false,
    error: undefined as unknown,
    refetch: vi.fn(),
  },
  sendMessageMutate: vi.fn(),
}));

vi.mock("@/application/hooks/chat/useHitlGates", () => ({
  useHitlGates: () => gatesState,
}));

// The card is covered by its own spec; the page contract needs the real card
// render though (agent name visible per gate) — keep the real implementation
// and only mock the decision mutation it triggers.
vi.mock("@/application/hooks/chat/useSendMessage", () => ({
  useSendMessage: () => ({
    mutate: sendMessageMutate,
    isPending: false,
    isError: false,
    error: null,
  }),
}));

const gateA: HitlGate = {
  threadId: "thread-a",
  agentName: "prospection-orchestrator",
  source: "cron",
  parkedAt: "2026-11-29T10:12:42Z",
  toolCalls: [{ id: "tc-a", name: "add_contacts_to_list_bulk", args: {} }],
};

const gateB: HitlGate = {
  threadId: "thread-b",
  agentName: "campaign-launcher",
  source: "chat",
  parkedAt: "2026-11-29T08:03:11Z",
  toolCalls: [{ id: "tc-b", name: "update_campaign_steps", args: {} }],
};

describe("HitlPage", () => {
  beforeEach(() => {
    gatesState.data = undefined;
    gatesState.isLoading = false;
    gatesState.isError = false;
    gatesState.error = undefined;
    sendMessageMutate.mockClear();
  });

  it("renders the page header with the pending count badge", () => {
    gatesState.data = [gateA, gateB];
    renderWithProviders(<HitlPage />, { initialEntries: ["/hitl"] });

    expect(screen.getByText(/2 pending approvals/i)).toBeInTheDocument();
  });

  it("renders one gate card per pending gate", () => {
    gatesState.data = [gateA, gateB];
    renderWithProviders(<HitlPage />, { initialEntries: ["/hitl"] });

    expect(screen.getByText("prospection-orchestrator")).toBeInTheDocument();
    expect(screen.getByText("campaign-launcher")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /open thread/i })).toHaveLength(2);
  });

  it("approves a gate inline from the page", async () => {
    gatesState.data = [gateA];
    const user = userEvent.setup();
    renderWithProviders(<HitlPage />, { initialEntries: ["/hitl"] });

    await user.click(screen.getByRole("button", { name: /approve/i }));

    const [payload] = sendMessageMutate.mock.calls[0];
    expect(payload).toEqual({
      decisions: [{ tool_call_id: "tc-a", action: "approve" }],
    });
  });

  it("shows the empty state when no gate is pending", () => {
    gatesState.data = [];
    renderWithProviders(<HitlPage />, { initialEntries: ["/hitl"] });

    expect(screen.getByText(/no pending approvals/i)).toBeInTheDocument();
  });

  it("shows the loading state while gates are fetching", () => {
    gatesState.isLoading = true;
    renderWithProviders(<HitlPage />, { initialEntries: ["/hitl"] });

    expect(screen.getByText(/loading/i)).toBeInTheDocument();
  });

  it("shows the error state with a retry control when the fetch fails", () => {
    gatesState.isError = true;
    gatesState.error = new Error("network down");
    renderWithProviders(<HitlPage />, { initialEntries: ["/hitl"] });

    expect(screen.getByText(/network down/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });
});
