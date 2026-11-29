import { AlertTriangle } from "lucide-react";
import AppShell from "@/application/components/layout/AppShell";
import HitlGateCard from "@/application/components/hitl/HitlGateCard";
import { useHitlGates } from "@/application/hooks/chat/useHitlGates";
import { Badge } from "@/application/components/ui/badge";
import { Button } from "@/application/components/ui/button";

/**
 * Pending human-approvals inbox (/hitl): every thread parked on a HITL gate
 * across the workspace, with inline decisions — so gated runs (chat, cron or
 * one-shot MCP) never wait silently on an unopened thread.
 */
export default function HitlPage() {
  const { data: gates, isLoading, isError, error, refetch } = useHitlGates();
  // The hook always returns a defined array, but stay defensive if a future
  // caller swaps it for a raw query result.
  const total = gates?.length ?? 0;

  return (
    <AppShell>
      <div
        className="hitl-view flex flex-1 flex-col gap-6 overflow-y-auto bg-bg p-4 md:p-8"
        data-od-id="hitl-view"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <p className="max-w-md font-body text-sm text-muted">
            Pending human-in-the-loop approvals. Each card is a gated run waiting on your decision —
            approve or reject inline, or open the thread for the full context.
          </p>
          <div className="flex items-center gap-3">
            <Badge variant="default" data-od-id="hitl-count">
              {total} pending {total === 1 ? "approval" : "approvals"}
            </Badge>
          </div>
        </div>

        {isLoading && (
          <output className="font-body text-sm text-muted" aria-live="polite">
            Loading pending approvals…
          </output>
        )}

        {isError && (
          <div
            className="flex flex-col items-start gap-3 border border-danger bg-bg p-4"
            role="alert"
          >
            <p className="font-mono text-xs text-danger">
              {error instanceof Error ? error.message : "Failed to load pending approvals"}
            </p>
            <Button type="button" variant="default" size="sm" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        )}

        {!isLoading && !isError && total === 0 && (
          <div className="flex items-center gap-2 border border-border bg-bg p-4">
            <AlertTriangle className="h-4 w-4 text-muted" aria-hidden="true" />
            <p className="font-body text-sm text-muted">No pending approvals — all clear.</p>
          </div>
        )}

        {total > 0 && (
          <div className="flex flex-col gap-4" data-od-id="hitl-gate-grid">
            {gates.map((gate) => (
              <HitlGateCard key={gate.threadId} gate={gate} />
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
