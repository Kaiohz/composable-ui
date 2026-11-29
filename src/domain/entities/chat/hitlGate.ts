import type { Thread } from "./thread";
import type { ToolCall } from "./message";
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
