import { Link } from "react-router-dom";
import { Repeat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useFinance, useFinanceMutation } from "@/lib/api";
import type { BillList, DetectedSubscription } from "@/lib/finance-types";
import { formatDate, formatEur, formatMoney } from "@/lib/format";
import { EmptyState, ErrorState, LoadingRows, Money, Page, Panel, Stat } from "@/components/finance/ui";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";

/**
 * Bills and subscriptions: repeating charges found in the bank transactions (KontoMate - Daily Jobs), the
 * ones due in the next 30 days, a charge that didn't come (missed) and a new price (two charges in a row).
 */
const Subscriptions = () => {
  const q = useFinance<BillList>("subscriptions.list");
  const update = useFinanceMutation("subscriptions.update");
  const { toast } = useToast();
  const active = q.data?.items.filter((s) => s.status === "active") ?? [];
  const ignored = q.data?.items.filter((s) => s.status === "ignored") ?? [];
  const soon = active.filter((s) => s.state === "missed" || s.state === "upcoming")
    .sort((a, b) => (a.next_expected ?? "").localeCompare(b.next_expected ?? ""));
  const hide = (s: DetectedSubscription) => update.mutate({ id: s.id, status: "ignored" }, { onSuccess: () => toast({ title: t("subscriptions.hidden", { name: s.display_name }) }) });

  return (
    <Page title={t("subscriptions.title")} subtitle={t("subscriptions.subtitle")}>
      {q.isLoading ? <LoadingRows rows={5} /> : q.error || !q.data ? <Panel><ErrorState error={q.error} onRetry={() => q.refetch()} /></Panel> : q.data.items.length ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Stat label={t("subscriptions.monthly")} value={<Money value={q.data.monthly_total_eur} />}
              hint={t("subscriptions.yearly", { amount: formatEur(q.data.monthly_total_eur * 12) })} />
            <Stat label={t("bills.next30")} value={<Money value={q.data.upcoming_total_eur} />}
              hint={q.data.missed_count ? t("bills.missedCount", { count: q.data.missed_count }) : t("bills.next30Hint")} />
          </div>
          {soon.length > 0 && (
            <Panel title={t("bills.comingUp")} description={t("bills.comingUpText")} bodyClassName="p-0">
              <List items={soon} action={t("subscriptions.notSub")} onAction={hide} showDue />
            </Panel>
          )}
          <Panel title={t("subscriptions.active", { count: active.length })} bodyClassName="p-0">
            {active.length === 0
              ? <p className="px-4 pb-4 text-sm text-muted-foreground sm:px-6">{t("subscriptions.noneActive")}</p>
              : <List items={active} action={t("subscriptions.notSub")} onAction={hide} />}
          </Panel>
          {ignored.length > 0 && (
            <Panel title={t("subscriptions.hiddenList", { count: ignored.length })} bodyClassName="p-0">
              <List items={ignored} muted action={t("subscriptions.restore")} onAction={(s) => update.mutate({ id: s.id, status: "active" })} />
            </Panel>
          )}
        </div>
      ) : (
        <Panel><EmptyState icon={Repeat} title={t("subscriptions.empty")}
          text={t("subscriptions.emptyText")}
          action={<Button asChild><Link to="/import?kind=transactions">{t("import.statementCta")}</Link></Button>} /></Panel>
      )}
    </Page>
  );
};

function List({ items, onAction, action, muted, showDue }: {
  items: DetectedSubscription[]; onAction: (s: DetectedSubscription) => void; action: string; muted?: boolean; showDue?: boolean;
}) {
  return (
    <ul className="divide-y divide-border">
      {items.map((s) => {
        const changed = s.prev_amount !== null && s.price_changed_at !== null && s.status === "active";
        return (
          <li key={s.id} className={cn("flex items-start gap-3 px-4 py-3 text-sm sm:items-center sm:px-5", muted && "opacity-70")}>
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium">
                <span className="truncate">{s.display_name}</span>
                {s.state === "missed" && s.status === "active" && (
                  <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-[11px] font-medium text-destructive">{t("bills.missed")}</span>
                )}
                {changed && (
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-foreground">
                    {t("bills.priceWas", { amount: formatMoney(s.prev_amount ?? 0, s.currency) })}
                  </span>
                )}
              </p>
              <p className="text-xs text-muted-foreground">
                {showDue && s.next_expected
                  ? t(s.state === "missed" ? "bills.missedText" : "bills.expected", { date: formatDate(s.next_expected) })
                  : <>{t("subscriptions.charges", { count: s.charges, date: formatDate(s.first_seen) })}{s.next_expected ? t("subscriptions.next", { date: formatDate(s.next_expected) }) : ""}</>}
              </p>
            </div>
            {/* On phones the button goes under the amount, so the name and dates keep most of the row. */}
            <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-3">
              <Money value={s.amount ?? s.avg_amount} currency={s.currency} />
              <Button size="sm" variant="ghost" className="-mr-3 sm:mr-0" onClick={() => onAction(s)}>{action}</Button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export default Subscriptions;
