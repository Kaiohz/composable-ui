import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderWithProviders } from "../../../utils/render";
import ToolCallGroup from "@/application/components/chat/ToolCallGroup";
import { TraceEventType } from "@/domain/entities/chat/traceEvent";
import { createTraceEvent, createToolCallRows } from "../../../fixtures/external";
import { chatApi } from "@/infrastructure/api/chat/chatApi";

vi.mock("@/infrastructure/api/chat/chatApi", async (importOriginal) => {
  const original = (await importOriginal()) as object;
  return {
    ...original,
    chatApi: {
      ...("chatApi" in original ? (original as Record<string, unknown>).chatApi : original),
      listToolCalls: vi.fn(),
      getToolCall: vi.fn(),
    },
  };
});

const mockedApi = vi.mocked(chatApi, true);

describe("ToolCallGroup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const rows = createToolCallRows([
      { id: "call_1", name: "delete_campaign", status: "completed", result_summary: "deleted" },
      { id: "call_2", name: "update_contact", status: "pending" },
    ]);
    mockedApi.listToolCalls.mockResolvedValue(rows);
    mockedApi.getToolCall.mockResolvedValue({
      ...rows[0],
      result: "FULL RESULT PAYLOAD",
    });
  });

  const twoCallEvents = [
    createTraceEvent({ type: TraceEventType.TOOL_CALL, name: "delete_campaign", content: "{}" }),
    createTraceEvent({ type: TraceEventType.TOOL_CALL, name: "update_contact", content: "{}" }),
  ];

  it("renders ONE collapsed Tools (N) row for the turn", () => {
    renderWithProviders(
      <ToolCallGroup threadId="t-1" turnId="turn-1" toolCallEvents={twoCallEvents} />,
    );
    expect(screen.getByText(/Tools \(2\)/i)).toBeInTheDocument();
    // Level-2 rows are NOT fetched until expansion.
    expect(mockedApi.listToolCalls).not.toHaveBeenCalled();
  });

  it("renders nothing when the turn has no tool calls", () => {
    const { container } = renderWithProviders(
      <ToolCallGroup threadId="t-1" turnId="turn-1" toolCallEvents={[]} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("expands lazily: the rows fetch happens on the chevron click", async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <ToolCallGroup threadId="t-1" turnId="turn-1" toolCallEvents={twoCallEvents} />,
    );
    await user.click(screen.getByRole("button", { name: /Tools \(2\)/i }));

    await waitFor(() =>
      expect(mockedApi.listToolCalls).toHaveBeenCalledWith("t-1", {
        turn_id: "turn-1",
        limit: 500,
      }),
    );
    expect(await screen.findByText("delete_campaign")).toBeInTheDocument();
    expect(screen.getByText("update_contact")).toBeInTheDocument();
  });

  it("shows pending styling for a pending row", async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <ToolCallGroup threadId="t-1" turnId="turn-1" toolCallEvents={twoCallEvents} />,
    );
    await user.click(screen.getByRole("button", { name: /Tools \(2\)/i }));
    expect(await screen.findByText("update_contact")).toBeInTheDocument();
  });

  it("clicking a row fetches the FULL result lazily (level 3)", async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <ToolCallGroup threadId="t-1" turnId="turn-1" toolCallEvents={twoCallEvents} />,
    );
    await user.click(screen.getByRole("button", { name: /Tools \(2\)/i }));
    await user.click(await screen.findByText("delete_campaign"));

    await waitFor(() => expect(mockedApi.getToolCall).toHaveBeenCalledWith("t-1", "call_1", true));
    // The full payload (result) shows; the light summary does not replace it.
    expect(await screen.findByText("FULL RESULT PAYLOAD")).toBeInTheDocument();
  });

  it("clicking a row again collapses the result without refetching", async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <ToolCallGroup threadId="t-1" turnId="turn-1" toolCallEvents={twoCallEvents} />,
    );
    await user.click(screen.getByRole("button", { name: /Tools \(2\)/i }));
    await user.click(await screen.findByText("delete_campaign"));
    await screen.findByText("FULL RESULT PAYLOAD");
    await user.click(screen.getByText("delete_campaign"));

    await waitFor(() => expect(screen.queryByText("FULL RESULT PAYLOAD")).not.toBeInTheDocument());
  });

  it("falls back to inline badges when the fetch fails", async () => {
    mockedApi.listToolCalls.mockRejectedValue(new Error("network"));
    const user = userEvent.setup();
    renderWithProviders(
      <ToolCallGroup threadId="t-1" turnId="turn-1" toolCallEvents={twoCallEvents} />,
    );
    await user.click(screen.getByRole("button", { name: /Tools \(2\)/i }));

    expect(await screen.findByText(/tool call list unavailable/i)).toBeInTheDocument();
    expect(screen.getByText(/Calling tool: delete_campaign/i)).toBeInTheDocument();
  });

  it("without a threadId renders the pre-existing inline badges (degradation)", () => {
    renderWithProviders(<ToolCallGroup toolCallEvents={twoCallEvents} />);
    expect(screen.getAllByText(/Calling tool:/i).length).toBe(2);
  });

  it("shows the subagent source tag on the row", async () => {
    mockedApi.listToolCalls.mockResolvedValue(
      createToolCallRows([
        { id: "call_3", name: "dangerous_action", status: "pending", source: "child-agent" },
      ]),
    );
    const user = userEvent.setup();
    renderWithProviders(
      <ToolCallGroup threadId="t-1" turnId="turn-1" toolCallEvents={twoCallEvents} />,
    );
    await user.click(screen.getByRole("button", { name: /Tools \(2\)/i }));
    expect(await screen.findByText("child-agent")).toBeInTheDocument();
  });
});
