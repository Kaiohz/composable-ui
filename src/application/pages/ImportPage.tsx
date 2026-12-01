import { useState } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import AppShell from "@/application/components/layout/AppShell";
import { Badge } from "@/application/components/ui/badge";
import { Button } from "@/application/components/ui/button";

/**
 * ImportPage — frontend-only surface for pulling agents and skills from
 * external AI tooling (OpenCode configuration). Mirrors the opendesign
 * mockup: a description header with an item-count badge, an import source
 * card, and an import grid placeholder. All actions are local-state mocks
 * with toast feedback — no API calls, no real scanning logic.
 */
export default function ImportPage() {
  const itemCount: number = 0; // mock value until real scanning/import lands
  const [hasScanned, setHasScanned] = useState(false);

  function handleImportFromOpenCode() {
    // Mock scan — real scanning logic is out of scope for this surface.
    setHasScanned(true);
    toast.success("OpenCode configuration imported");
  }

  function handleRescan() {
    toast.success("Rescan complete");
  }

  return (
    <AppShell>
      <div
        className="flex flex-1 flex-col gap-6 overflow-y-auto bg-bg p-4 md:p-8"
        data-od-id="import-view"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <p className="max-w-md font-body text-sm text-muted">
            Pull agents and skills from external AI tooling. Scan an OpenCode configuration once,
            review what was found, import into your fleet.
          </p>
          <div className="flex items-center gap-3">
            <Badge variant="default" data-od-id="import-count">
              {itemCount} item{itemCount === 1 ? "" : "s"}
            </Badge>
          </div>
        </div>

        <section
          className="border border-border bg-surface"
          data-od-id="import-source-card"
          aria-label="OpenCode import source"
        >
          <div className="flex flex-col gap-5 p-5 lg:flex-row lg:items-center">
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center border border-border bg-surface-warm text-accent"
              aria-hidden="true"
            >
              <Download className="h-6 w-6" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="mb-1 font-display text-lg uppercase tracking-[0.06em] text-fg">
                OpenCode configuration
              </h3>
              <p className="mb-3 max-w-[60ch] font-body text-sm text-muted">
                Scans opencode.json / opencode.jsonc plus any agent/ directories for agents and
                skills that can be imported into your fleet.
              </p>
              <div className="flex flex-wrap gap-2">
                <Badge variant="accent">agents</Badge>
                <Badge variant="accent">skills</Badge>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap gap-3">
              {hasScanned ? (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleRescan}
                  data-od-id="opencode-import-rescan"
                >
                  Rescan
                </Button>
              ) : null}
              <Button
                type="button"
                variant="default"
                onClick={handleImportFromOpenCode}
                data-od-id="opencode-import-scan"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Import from OpenCode
              </Button>
            </div>
          </div>
        </section>

        <div
          className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3"
          data-od-id="import-grid"
        >
          <p className="col-span-full py-24 text-center font-mono text-sm text-muted">
            No items imported yet. Scan an OpenCode configuration to get started.
          </p>
        </div>
      </div>
    </AppShell>
  );
}
