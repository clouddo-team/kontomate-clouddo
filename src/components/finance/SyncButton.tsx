import { useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { apiPost, useRefreshFinance } from "@/lib/api";
import { config } from "@/lib/config";
import { translateApiError } from "@/lib/errors";
import { t } from "@/i18n";

interface SyncResponse {
  ok: boolean;
  results: { provider: string; name: string; ok: boolean; error?: string }[];
}

/**
 * "Sync": reads fresh data now from every connected bank and platform, one platform (provider) or one bank
 * (connectionId). With the user present, the bank's few-unattended-reads-a-day limit doesn't apply.
 */
export function SyncButton({ provider, connectionId, size = "sm", label: labelProp }: {
  provider?: string; connectionId?: number; size?: "sm" | "default"; label?: string;
}) {
  const label = labelProp ?? t("sync.button");
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();
  const refresh = useRefreshFinance();

  const run = async () => {
    setBusy(true);
    try {
      const res = await apiPost<SyncResponse>(config.routes.connections, { action: "sync", provider, connection_id: connectionId }, 180_000);
      const failed = res.results.filter((r) => !r.ok);
      if (!res.results.length) {
        toast({ title: t("sync.noPlatforms"), description: t("sync.noPlatformsText") });
      } else if (failed.length) {
        toast({
          title: t("sync.partial", { ok: res.results.length - failed.length, total: res.results.length }),
          description: failed.map((f) => `${f.name}: ${translateApiError(f.error) ?? ""}`).join("; "),
          variant: "destructive",
        });
      } else {
        toast({ title: t("sync.done"), description: res.results.map((r) => r.name).join(", ") });
      }
      refresh();
    } catch (error) {
      toast({ title: t("sync.failed"), description: error instanceof Error ? error.message : "", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button variant="outline" size={size} onClick={run} disabled={busy}>
      {busy ? <Loader2 className="animate-spin" /> : <RefreshCw />}
      <span className="hidden sm:inline">{busy ? t("sync.busy") : label}</span>
      <span className="sr-only sm:hidden">{label}</span>
    </Button>
  );
}
