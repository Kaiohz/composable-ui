/**
 * Tool call lifecycle row (runtime state served by the tool_calls table).
 *
 * Domain-pure: no React/UI imports. Light rows for the grouped chat display;
 * the FULL tool result is fetched lazily by the detail endpoint.
 */

export const TOOL_CALL_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "edited",
  "completed",
  "auto_rejected",
  "failed",
] as const;

export type ToolCallStatus = (typeof TOOL_CALL_STATUSES)[number];

export interface ToolCallRow {
  /** The langgraph tool_call id (row primary key). */
  id: string;
  thread_id: string;
  turn_id: string;
  name: string;
  args: Record<string, unknown> | null;
  status: ToolCallStatus;
  /** Subagent tag when the gate ran inside a task subagent. */
  source: string | null;
  /** Light result projection (<= 500 chars, null while undetermined). */
  result_summary: string | null;
  result_event_id: string | null;
  error: string | null;
  created_at: string;
  decided_at: string | null;
}

export interface ToolCallDetail {
  /** The same row fields, plus the FULL result when `include_result` was set. */
  result?: string | null;
}

/** A human-facing status glyph set for the grouped rows. */
export function toolCallStatusGlyph(status: ToolCallStatus): string {
  switch (status) {
    case "pending":
      return "⏸";
    case "failed":
      return "✕";
    case "auto_rejected":
      return "⊘";
    case "rejected":
    case "edited":
    case "completed":
    case "approved":
      return "✓";
    default:
      return "•";
  }
}
