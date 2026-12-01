import type { Thread } from "./thread";
import type { ToolCall } from "./message";
import type { ToolCallRow } from "./toolCall";
import { MessageRole, MessageStatus } from "./message";
import type { ThreadSource } from "./threadSource";

/**
 * A pending human-in-the-loop gate: a thread whose LAST message is an AI
 * message parked `awaiting_hitl` with at least one gated tool call awaiting
 * an owner decision.
 */
export interface HitlGate {
  /** Thread parked at the gate — the approval target. */
  threadId: string;
  /** Agent that hit the gate (e.g. "prospection-orchestrator"). */
  agentName: string;
  /** Immutable thread origin (chat / cron / mcp); null for legacy rows. */
  source: ThreadSource | null;
  /** Timestamp of the awaiting_hitl AI message (when the gate parked). */
  parkedAt: string;
  /** Gated tool calls awaiting a decision, in call order. */
  toolCalls: ToolCall[];
}

/**
 * Derive the pending HITL gates from the thread list.
 *
 * Business rules:
 *   - Only threads whose LAST message is an AI message with status
 *     `awaiting_hitl` AND at least one tool call are pending gates.
 *   - A thread resumed after a decision (last message human, or a newer
 *     completed AI message) is NOT a gate anymore.
 *   - Gates are returned newest-parked first (ISO 8601 timestamps sort
 *     lexicographically).
 */
export function deriveHitlGates(threads: readonly Thread[]): HitlGate[] {
  const gates: HitlGate[] = [];
  for (const thread of threads) {
    const last = thread.messages.at(-1);
    if (!last) continue;
    if (last.role !== MessageRole.AI) continue;
    if (last.status !== MessageStatus.AWAITING_HITL) continue;
    if (!last.tool_calls || last.tool_calls.length === 0) continue;
    gates.push({
      threadId: thread.id,
      agentName: thread.agent_name,
      source: thread.source,
      parkedAt: last.timestamp,
      toolCalls: last.tool_calls,
    });
  }
  return gates.sort((a, b) => b.parkedAt.localeCompare(a.parkedAt));
}

/**
 * Drop gates whose agent no longer exists in the catalog.
 *
 * Their threads can never be resumed (the backend cannot rebuild a runner
 * for a deleted agent), so surfacing them only offers decisions that always
 * fail. Fail-open: while the catalog has not loaded (or failed to load) every
 * gate stays visible.
 */
export function filterGatesWithExistingAgents(
  gates: readonly HitlGate[],
  agents: readonly { name: string }[] | null | undefined,
): HitlGate[] {
  if (!agents) return [...gates];
  const knownAgents = new Set(agents.map((agent) => agent.name));
  return gates.filter((gate) => knownAgents.has(gate.agentName));
}

/**
 * Map the projection's pending rows into panel-decidable tool calls — the
 * id/name/args projection only (results are fetched by the detail surface).
 */
export function pendingRowsAsToolCalls(rows: readonly ToolCallRow[]): ToolCall[] {
  return rows.map((row) => ({ id: row.id, name: row.name, args: row.args ?? {} }));
}

/**
 * Pick the decision targets for a HITL surface.
 *
 * The projection rows WIN whenever they are present: they are the exact ids
 * the backend's `_validate_resume_coverage` matches decisions against, and the
 * only complete list for subagent parks (the parked message only wraps the
 * `task` call). When the projection has no rows the parked message's own tool
 * calls are the LEGACY fallback — a park predating the tool_calls table (the
 * backend then skips its projection-based validation too) or a failed read.
 */
export function resolveGateToolCalls(
  rows: readonly ToolCallRow[],
  fallback: readonly ToolCall[],
): ToolCall[] {
  const resolved = pendingRowsAsToolCalls(rows);
  return resolved.length > 0 ? resolved : [...fallback];
}

/**
 * Translate a HITL decision failure into a human-readable message.
 *
 * The backend errors are contract-level sentences; the decision surfaces show
 * the mapped text so the owner understands what happened without knowing the
 * engine internals. Unknown errors pass through untouched.
 */
export function friendlyHitlError(message: string): string {
  if (/no pending interrupt/i.test(message)) {
    return "This gate was already decided — the thread is resuming or finished. It will clear on the next refresh.";
  }
  if (
    /none of the tool calls are pending a decision/i.test(message)
  ) {
    return "This gate was already decided (your action was recorded) — the thread is resuming or finished. The panel will clear on the next refresh.";
  }
  if (
    /unknown tool_call_id/i.test(message) ||
    /missing decision for .* interrupted tool call/i.test(message)
  ) {
    return "The pending gates changed while you were deciding. Refresh the thread and decide again.";
  }
  if (/agent config not found in store/i.test(message)) {
    return "The agent behind this thread no longer exists, so this gate cannot be resumed.";
  }
  return message;
}
