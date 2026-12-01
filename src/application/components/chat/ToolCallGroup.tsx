import { useMemo, useState } from "react";
import { ChevronDown, Wrench } from "lucide-react";
import { cn } from "@/application/lib/utils";
import { toolResultDisplayText } from "@/application/lib/toolResultDisplay";
import type { TraceEvent } from "@/domain/entities/chat/traceEvent";
import type { ToolCallStatus as ToolCallRowStatus } from "@/domain/entities/chat/toolCall";
import { toolCallStatusGlyph } from "@/domain/entities/chat/toolCall";
import ToolCallBadge from "@/application/components/chat/ToolCallBadge";
import { useToolCalls } from "@/application/hooks/chat/useToolCalls";
import { useToolCallDetail } from "@/application/hooks/chat/useToolCallDetail";

interface ToolCallGroupProps {
  threadId?: string;
  turnId?: string | null;
  /** The turn's TOOL_CALL events (announcement order) — the legacy/stream
   * fallback for the badge count. */
  toolCallEvents: TraceEvent[];
  /** The turn's announced count (the light DTO badge) — wins over the events. */
  toolCallCount?: number;
  /** Whether the lazy rows fetch may run (default: expand fetches). */
  enabled?: boolean;
}

const STATUS_TEXT: Record<string, string> = {
  pending: "pending",
  approved: "approved",
  rejected: "rejected",
  edited: "edited",
  completed: "done",
  auto_rejected: "auto-rejected",
  failed: "failed",
};

function statusRowClass(status: ToolCallRowStatus | undefined): string {
  if (status === "pending") return "border-warning text-warning";
  if (status === "failed" || status === "rejected" || status === "auto_rejected")
    return "border-danger text-danger";
  return "border-border-soft text-muted";
}

/**
 * The grouped tool display for a historical turn (spec feat-hitl-tool-calls):
 *
 * 1. one collapsed "Tools (N)" row per turn (N = the DTO badge, or the
 *    timeline announcements as fallback);
 * 2. expanding it fetches the light tool_call rows lazily (level 2);
 * 3. clicking a row fetches its FULL result lazily (level 3).
 *
 * Degradations: without a threadId the pre-existing badges render inline;
 * a failed fetch falls back to the timeline-derived badges too.
 */
export default function ToolCallGroup({
  threadId,
  turnId,
  toolCallEvents,
  toolCallCount,
  // The hook consumes the enable flag on its own (open-state gated); the prop
  // stays part of the public surface for callers that pass it explicitly.
  enabled: _enabled = true,
}: Readonly<ToolCallGroupProps>) {
  const [open, setOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const fallbackCalls = useMemo(() => toolCallEvents.filter((ev) => ev.name), [toolCallEvents]);
  // The DTO badge (light history contract) wins; timeline announcements are
  // the fallback (streamed/legacy payloads).
  const count = toolCallCount ?? fallbackCalls.length;
  const threadCallFetchable = Boolean(threadId) && count > 0;
  const rows = useToolCalls(open && threadCallFetchable ? threadId : undefined, turnId);
  const detail = useToolCallDetail(threadId, open ? selectedId : null);

  if (count === 0) return null;

  if (!threadId) {
    return (
      <div className="flex flex-col gap-2">
        {fallbackCalls.map((call) => (
          <ToolCallBadge
            key={call.id}
            name={call.name ?? "unknown"}
            args={call.content}
            source={call.source}
          />
        ))}
      </div>
    );
  }

  const rowsAvailable = rows.data !== undefined && rows.data.length > 0;

  return (
    <div
      data-od-id="tool-call-group"
      className="border border-border-soft bg-surface-warm font-mono text-xs"
    >
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-3 py-2 text-accent"
      >
        <ChevronDown
          className={cn("h-3.5 w-3.5 transition-transform duration-fast", open && "rotate-180")}
          aria-hidden="true"
        />
        <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="uppercase tracking-[0.1em]">Tools ({count})</span>
      </button>

      {open && (
        <div className="flex flex-col gap-1 border-t border-border-soft bg-bg px-3 py-2">
          {rows.isLoading && (
            <span className="py-1 font-body text-xs text-muted" aria-live="polite">
              Loading tool calls…
            </span>
          )}
          {rows.isError && (
            // Fetch failed: the timeline-derived badges keep the information visible.
            <div className="flex flex-col gap-2 py-1">
              <span className="font-body text-xs text-danger">
                Tool call list unavailable — showing announcements:
              </span>
              {fallbackCalls.map((call) => (
                <ToolCallBadge
                  key={call.id}
                  name={call.name ?? "unknown"}
                  args={call.content}
                  source={call.source}
                />
              ))}
            </div>
          )}
          {rowsAvailable &&
            (rows.data ?? []).map((row) => {
              const isSel = row.id === selectedId;
              return (
                <div key={row.id} data-od-id={`tool-call-row-${row.id}}`}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(isSel ? null : row.id);
                    }}
                    aria-expanded={isSel}
                    className={cn(
                      "flex w-full items-center gap-2 border bg-surface px-2 py-1.5 text-left",
                      statusRowClass(row.status),
                    )}
                  >
                    <span aria-hidden="true">{toolCallStatusGlyph(row.status)}</span>
                    <span
                      className={cn(
                        "truncate",
                        row.status === "pending" && "uppercase tracking-[0.1em]",
                      )}
                    >
                      {row.name}
                    </span>
                    <span className="font-body text-[10px] text-muted">
                      {STATUS_TEXT[row.status] ?? row.status}
                    </span>
                    {row.source && (
                      <span className="ml-auto font-body text-[10px] text-cyan">{row.source}</span>
                    )}
                    <ChevronDown
                      className={cn("h-3 w-3 transition-transform", isSel && "rotate-180")}
                      aria-hidden="true"
                    />
                  </button>
                  {isSel && (
                    <div className="flex flex-col gap-1 border-l border-border-soft px-2 py-1">
                      {detail.isLoading && (
                        <span className="font-body text-xs text-muted">Loading result…</span>
                      )}
                      {detail.isError && (
                        <span className="font-body text-xs text-danger">Result unavailable.</span>
                      )}
                      {detail.data?.result != null ? (
                        <pre className="overflow-x-auto whitespace-pre-wrap break-words text-xs text-fg-2">
                          {toolResultDisplayText(detail.data.result)}
                        </pre>
                      ) : (
                        !detail.isLoading &&
                        !detail.isError && (
                          <span className="font-body text-xs text-muted">
                            {row.result_summary ?? "No result recorded."}
                          </span>
                        )
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          {!rowsAvailable && !rows.isLoading && !rows.isError && (
            <div className="flex flex-col gap-2 py-1">
              <span className="font-body text-xs text-muted">
                No recorded calls — showing announcements:
              </span>
              {fallbackCalls.map((call) => (
                <ToolCallBadge
                  key={call.id}
                  name={call.name ?? "unknown"}
                  args={call.content}
                  source={call.source}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
