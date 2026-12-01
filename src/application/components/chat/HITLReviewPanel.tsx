import { useMemo, useRef, useState } from "react";
import { AlertTriangle, Check, Loader2, X } from "lucide-react";
import { Badge } from "@/application/components/ui/badge";
import { Button } from "@/application/components/ui/button";
import { Input } from "@/application/components/ui/input";
import { useSendMessage } from "@/application/hooks/chat/useSendMessage";
import { usePendingHitl } from "@/application/hooks/chat/usePendingHitl";
import { useHitlResuming } from "@/application/stores/useHitlResumingStore";
import { friendlyHitlError, resolveGateToolCalls } from "@/domain/entities/chat/hitlGate";
import type { ToolCall } from "@/domain/entities/chat/message";
import type { HitlDecisionInput } from "@/domain/entities/chat/chatRequest";

interface HITLReviewPanelProps {
  toolCalls: ToolCall[];
  threadId: string;
}

type DecisionAction = "approve" | "reject";

interface ToolDecisionRowProps {
  toolCall: ToolCall;
  isRejecting: boolean;
  rejectReason: string;
  isDecided: boolean;
  isLocked: boolean;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
  onReasonChange: (id: string, reason: string) => void;
  onConfirmReject: (id: string) => void;
}

function ToolDecisionRow({
  toolCall,
  isRejecting,
  rejectReason,
  isDecided,
  isLocked,
  onApprove,
  onReject,
  onReasonChange,
  onConfirmReject,
}: Readonly<ToolDecisionRowProps>) {
  return (
    <div className="border-t border-border">
      <div className="px-3 py-2">
        <span className="font-mono text-xs text-fg">{toolCall.name}</span>
      </div>
      {toolCall.args && Object.keys(toolCall.args).length > 0 && (
        <pre className="overflow-x-auto bg-bg px-3 py-2 font-mono text-xs text-fg-2">
          {JSON.stringify(toolCall.args, null, 2)}
        </pre>
      )}
      <div className="flex flex-wrap gap-2 p-3">
        <Button
          type="button"
          variant="success"
          size="sm"
          onClick={() => onApprove(toolCall.id)}
          disabled={isLocked}
        >
          <Check className="h-3.5 w-3.5" />
          Approve {toolCall.name}
        </Button>
        <Button
          type="button"
          variant="destructive"
          size="sm"
          onClick={() => onReject(toolCall.id)}
          disabled={isLocked}
        >
          <X className="h-3.5 w-3.5" />
          Reject {toolCall.name}
        </Button>
        {isDecided && !isRejecting && <Badge variant="default">decision recorded</Badge>}
      </div>
      {isRejecting && (
        <div className="flex flex-wrap gap-2 border-t border-border p-3">
          <Input
            type="text"
            value={rejectReason}
            onChange={(e) => onReasonChange(toolCall.id, e.target.value)}
            placeholder="Reason for rejection (optional)"
            className="flex-1"
          />
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={() => onConfirmReject(toolCall.id)}
            disabled={isLocked}
          >
            Confirm Reject
          </Button>
        </div>
      )}
    </div>
  );
}

/**
 * Direct-apply HITL decisions — no Submit step.
 *
 * Single pending tool call: one click sends the decision immediately.
 * Multiple pending tool calls: each click records that call's decision; the
 * moment every call is decided, ONE mutation fires with the full decisions
 * payload (the backend requires a decision per pending gate, so a partial
 * submit is impossible and nothing is silently defaulted to approve).
 *
 * A Reject is only recorded on Confirm Reject — opening the reason input
 * must never send anything (the owner may still change their mind).
 */
export default function HITLReviewPanel({ toolCalls, threadId }: Readonly<HITLReviewPanelProps>) {
  const [isReviewing, setIsReviewing] = useState(false);
  const [decisions, setDecisions] = useState<Record<string, DecisionAction>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const sendMessage = useSendMessage(threadId);
  // Decision ids come from the projection ("subagent gates INCLUDED") — the
  // parked message's tool_calls are the legacy fallback (no rows / read
  // failure), never the source when the endpoint answers.
  const pendingGates = usePendingHitl(threadId);
  const gateToolCalls = useMemo(
    () => resolveGateToolCalls(pendingGates.data ?? [], toolCalls),
    [pendingGates.data, toolCalls],
  );
  // Shared across surfaces: while a decision POST for this thread is in
  // flight anywhere (the /hitl inbox card included), lock this panel too.
  const isResumingElsewhere = useHitlResuming(threadId);
  // The panel also waits for the projection read: deciding on the wrapper ids
  // while the definitive gate list is still loading would always 409.
  const isResolvingGates = pendingGates.data === undefined && !pendingGates.isError;
  const isResuming = sendMessage.isPending || isResumingElsewhere || isResolvingGates;
  // Canonical record — refs avoid the stale-closure lost-update hazard when
  // decisions are recorded across several handlers in one render cycle.
  const decisionsRef = useRef<Record<string, DecisionAction>>({});
  const reasonsRef = useRef<Record<string, string>>({});

  function submitDecisions(decisionsPayload: HitlDecisionInput[]) {
    sendMessage.mutate({ decisions: decisionsPayload });
    setIsReviewing(false);
    decisionsRef.current = {};
    reasonsRef.current = {};
    setDecisions({});
    setReasons({});
    setRejectingId(null);
  }

  function buildDecision(id: string, action: DecisionAction): HitlDecisionInput {
    if (action === "reject") {
      const reason = reasonsRef.current[id];
      if (reason) {
        return { tool_call_id: id, action: "reject", reason };
      }
      return { tool_call_id: id, action: "reject" };
    }
    return { tool_call_id: id, action: "approve" };
  }

  function recordDecision(id: string, action: DecisionAction) {
    decisionsRef.current = { ...decisionsRef.current, [id]: action };
    setDecisions(decisionsRef.current);
    // Auto-send the full payload as soon as every pending tool call carries
    // a recorded decision (single call included).
    if (gateToolCalls.length > 0 && gateToolCalls.every((tc) => decisionsRef.current[tc.id])) {
      submitDecisions(gateToolCalls.map((tc) => buildDecision(tc.id, decisionsRef.current[tc.id])));
    }
  }

  function handleApprove(id: string) {
    // Records and possibly auto-sends; never touches another row's open
    // reject-reason input (each row owns its confirming state).
    recordDecision(id, "approve");
  }

  function handleReject(id: string) {
    // Opening the reason input records nothing — Confirm Reject does.
    setRejectingId(id);
  }

  function handleReasonChange(id: string, reason: string) {
    reasonsRef.current = { ...reasonsRef.current, [id]: reason };
    setReasons(reasonsRef.current);
  }

  function handleConfirmReject(id: string) {
    recordDecision(id, "reject");
    setRejectingId(null);
  }

  const hasToolCalls = gateToolCalls.length > 0;

  return (
    <div data-od-id="hitl-panel" className="mt-2 border border-warn bg-bg">
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-warn" aria-hidden="true" />
          <span className="font-mono text-xs text-fg">Validation required</span>
        </div>
        {!isReviewing && hasToolCalls && (
          <Button type="button" variant="ghost" size="sm" onClick={() => setIsReviewing(true)}>
            Review Data
          </Button>
        )}
      </div>

      {hasToolCalls && isReviewing && (
        <>
          {gateToolCalls.map((tc) => (
            <ToolDecisionRow
              key={tc.id}
              toolCall={tc}
              isRejecting={rejectingId === tc.id}
              rejectReason={reasons[tc.id] ?? ""}
              isDecided={Boolean(decisions[tc.id])}
              isLocked={isResuming}
              onApprove={handleApprove}
              onReject={handleReject}
              onReasonChange={handleReasonChange}
              onConfirmReject={handleConfirmReject}
            />
          ))}
        </>
      )}
      {hasToolCalls && !isReviewing && (
        <div className="border-t border-border px-3 py-2">
          {gateToolCalls.map((tc) => (
            <div key={tc.id} className="font-mono text-xs text-fg">
              {tc.name}
            </div>
          ))}
        </div>
      )}
      {!hasToolCalls && (
        <div className="border-t border-border px-3 py-2">
          <span className="font-mono text-xs text-fg">Unknown tool</span>
        </div>
      )}

      {isResuming && (
        <output
          className="flex items-center gap-2 border-t border-border p-3"
          data-od-id="hitl-resuming"
        >
          <Loader2 className="h-3.5 w-3.5 animate-spin text-muted" aria-hidden="true" />
          <span className="font-body text-sm text-muted">
            Resuming thread… The decision is running — this can take a few minutes.
          </span>
        </output>
      )}

      {sendMessage.isError && sendMessage.error && (
        <div className="border-t border-danger p-3">
          <p className="font-mono text-xs text-danger">
            {friendlyHitlError(sendMessage.error.message)}
          </p>
        </div>
      )}
    </div>
  );
}
