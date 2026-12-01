import { useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Check, ExternalLink, Loader2, X } from "lucide-react";
import { Badge } from "@/application/components/ui/badge";
import { Button } from "@/application/components/ui/button";
import { Input } from "@/application/components/ui/input";
import { useSendMessage } from "@/application/hooks/chat/useSendMessage";
import { usePendingHitl } from "@/application/hooks/chat/usePendingHitl";
import { useHitlResuming } from "@/application/stores/useHitlResumingStore";
import { friendlyHitlError, resolveGateToolCalls } from "@/domain/entities/chat/hitlGate";
import type { HitlDecisionInput } from "@/domain/entities/chat/chatRequest";
import type { HitlGate } from "@/domain/entities/chat/hitlGate";

interface HitlGateCardProps {
  gate: HitlGate;
}

/** Compact, human-readable parked time (same locale as the rest of the UI). */
function formatParkedAt(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleString();
}

/**
 * One pending HITL gate: a thread parked awaiting_hitl, its gated tool calls,
 * and inline Approve / Reject (optional reason) decisions — one submit
 * covering every tool call of the thread, same payload contract as the chat's
 * HITLReviewPanel. An "Open thread" link gives the full conversation context.
 */
export default function HitlGateCard({ gate }: Readonly<HitlGateCardProps>) {
  const [isReviewing, setIsReviewing] = useState(false);
  const [isRejecting, setIsRejecting] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const sendMessage = useSendMessage(gate.threadId);
  // Decision ids come from the projection ("subagent gates INCLUDED"); the
  // gate's message-derived tool calls are the legacy fallback (no rows / read
  // failure). Same contract as the chat's HITLReviewPanel.
  const pendingGates = usePendingHitl(gate.threadId);
  // The projection read holds the decisions too: the wrapper ids of a
  // subagent park would always 409.
  const isResolvingGates = pendingGates.data === undefined && !pendingGates.isError;
  const gateToolCalls = resolveGateToolCalls(pendingGates.data ?? [], gate.toolCalls);
  // The decision POST holds until the whole resumed turn finishes (minutes):
  // the shared resuming mark keeps EVERY surface — this card, the chat panel,
  // a re-mounted card — locked against a second decision.
  const isResumingElsewhere = useHitlResuming(gate.threadId);
  const isResuming = sendMessage.isPending || isResumingElsewhere || isResolvingGates;

  function submitDecisions(decisions: HitlDecisionInput[]) {
    sendMessage.mutate({ decisions });
  }

  function handleApprove() {
    submitDecisions(gateToolCalls.map((tc) => ({ tool_call_id: tc.id, action: "approve" })));
  }

  function handleConfirmReject() {
    const reason = rejectReason.trim();
    submitDecisions(
      gateToolCalls.map((tc) =>
        reason
          ? { tool_call_id: tc.id, action: "reject", reason }
          : { tool_call_id: tc.id, action: "reject" },
      ),
    );
  }

  return (
    <div data-od-id="hitl-gate-card" className="flex flex-col gap-3 border border-warn bg-bg p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-warn" aria-hidden="true" />
          <span className="font-body text-sm font-semibold text-fg">{gate.agentName}</span>
          <Badge variant="default">{gate.source ?? "chat"}</Badge>
        </div>
        <span className="font-mono text-xs text-muted">
          {formatParkedAt(gate.parkedAt)} · {gate.threadId.slice(0, 8)}
        </span>
      </div>

      <div className="flex flex-col gap-1">
        {gateToolCalls.map((tc) => (
          <div key={tc.id}>
            <div className="font-mono text-xs text-fg">{tc.name}</div>
            {isReviewing && tc.args && Object.keys(tc.args).length > 0 && (
              <pre className="overflow-x-auto bg-surface-warm px-3 py-2 font-mono text-xs text-fg-2">
                {JSON.stringify(tc.args, null, 2)}
              </pre>
            )}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="success"
          size="sm"
          onClick={handleApprove}
          disabled={isResuming}
        >
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
          Approve
        </Button>
        <Button
          type="button"
          variant="destructive"
          size="sm"
          onClick={() => setIsRejecting((prev) => !prev)}
          disabled={isResuming}
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          Reject
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setIsReviewing((prev) => !prev)}
          disabled={isResuming}
        >
          Review Data
        </Button>
        <Link
          to={`/chat/${gate.threadId}`}
          className="inline-flex items-center gap-1 font-body text-sm text-accent hover:underline"
        >
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          Open thread
        </Link>
      </div>

      {isResuming && (
        <output
          className="flex items-center gap-2 border-t border-border pt-3"
          data-od-id="hitl-resuming"
        >
          <Loader2 className="h-3.5 w-3.5 animate-spin text-muted" aria-hidden="true" />
          <span className="font-body text-sm text-muted">
            Resuming thread… The decision is running — this can take a few minutes.
          </span>
        </output>
      )}

      {isRejecting && (
        <div className="flex flex-wrap gap-2 border-t border-border pt-3">
          <Input
            type="text"
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Reason for rejection (optional)"
            className="flex-1"
          />
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={handleConfirmReject}
            disabled={isResuming}
          >
            Confirm Reject
          </Button>
        </div>
      )}

      {sendMessage.isError && sendMessage.error && (
        <div className="border-t border-danger pt-3">
          <p className="font-mono text-xs text-danger">
            {friendlyHitlError(sendMessage.error.message)}
          </p>
        </div>
      )}
    </div>
  );
}
