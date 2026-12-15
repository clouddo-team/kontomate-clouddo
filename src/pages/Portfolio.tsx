import { useState } from "react";
import { PriceAttribution } from "@/components/finance/PriceAttribution";
import { Link } from "react-router-dom";
import { Coins, FileUp, Loader2, PieChart, Plus, ReceiptText, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useFinance, useFinanceMutation } from "@/lib/api";
import type { Holding, InvestmentIncome, Portfolio as PortfolioData, Purchase } from "@/lib/finance-types";
import { ASSET_CLASS_LABEL, formatDate, formatEur, formatPct, formatQuantity, formatPrice } from "@/lib/format";
import { t } from "@/i18n";
import { displayName } from "@/lib/seed-names";
import { ChangePill, ConfirmAction, EmptyState, ErrorState, Field, LoadingRows, Money, NativeSelect, Page, Panel, Stat } from "@/components/finance/ui";
import { Breakdown, SimpleBars } from "@/components/finance/charts";
import { cn } from "@/lib/utils";
import { amountError, invalidProps, parseNum, quantityError } from "@/lib/validate";

const Portfolio = () => {
  const q = useFinance<PortfolioData>("portfolio.holdings");
  const income = useFinance<InvestmentIncome>("portfolio.income");

  return (
    <Page title={t("portfolio.title")} subtitle={t("portfolio.subtitle")} wide
      right={<AddAssetDialog />}>
      {q.isLoading ? <LoadingRows rows={8} /> : q.error || !q.data ? <Panel><ErrorState error={q.error} onRetry={() => q.refetch()} /></Panel> : (
        <div className="space-y-4">
          {/* Tablet (sidebar open, ~500 px of content): two columns, the profit/loss across both. */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 md:grid-cols-2 lg:grid-cols-3">
            <Stat label={t("portfolio.value")} value={<Money value={q.data.totals.value_eur} />} />
            <Stat label={t("portfolio.invested")} value={<Money value={q.data.totals.cost_eur} />} />
            <Stat className="md:col-span-2 lg:col-span-1" label={t("portfolio.pnl")} value={<Money value={q.data.totals.pnl_eur} tone="auto" sign />}
              hint={q.data.totals.cost_eur ? formatPct((q.data.totals.pnl_eur / q.data.totals.cost_eur) * 100) : undefined} />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <Panel title={t("portfolio.allocation")}>
              <Tabs defaultValue="class">
                <TabsList className="mb-4 w-full">
                  <TabsTrigger value="class" className="flex-1">{t("portfolio.byClass")}</TabsTrigger>
                  <TabsTrigger value="platform" className="flex-1">{t("portfolio.byPlatform")}</TabsTrigger>
                  <TabsTrigger value="currency" className="flex-1">{t("portfolio.byCurrency")}</TabsTrigger>
                </TabsList>
                <TabsContent value="class"><Breakdown data={q.data.by_class} stack /></TabsContent>
                <TabsContent value="platform"><Breakdown data={q.data.by_platform} labels={{}} stack /></TabsContent>
                <TabsContent value="currency"><Breakdown data={q.data.by_currency} labels={{}} stack /></TabsContent>
              </Tabs>
            </Panel>
            <Panel title={t("portfolio.assets")} description={t("portfolio.positions", { count: q.data.items.length })} bodyClassName="p-0">
              {q.data.items.length ? <HoldingsTable items={q.data.items} /> : (
                <EmptyState icon={PieChart} title={t("portfolio.noAssets")}
                  text={t("portfolio.noAssetsText")}
                  action={<Button asChild variant="outline"><Link to="/import?kind=holdings">{t("import.positionsCta")}</Link></Button>} />
              )}
            </Panel>
          </div>

          <PurchasesPanel />
          <IncomePanel q={income} />
        </div>
      )}
      <PriceAttribution />
    </Page>
  );
};

function HoldingsTable({ items }: { items: Holding[] }) {
  const del = useFinanceMutation("portfolio.manual_delete");
  const { toast } = useToast();
  const removeButton = (h: Holding) => (
    <ConfirmAction
      trigger={<Button variant="ghost" size="icon" aria-label={t("portfolio.remove", { symbol: h.symbol })}><Trash2 className="h-4 w-4" /></Button>}
      title={t("portfolio.removeTitle", { symbol: h.symbol })} description={t("portfolio.removeText")}
      confirmLabel={t("portfolio.removeConfirm")} pending={del.isPending}
      onConfirm={() => del.mutate({ id: h.id }, {
        onSuccess: () => toast({ title: t("portfolio.removed", { symbol: h.symbol }) }),
        onError: (e) => toast({ title: t("portfolio.notRemoved"), description: e.message, variant: "destructive" }),
      })} />
  );
  return (
    <>
    {/* Phones: one card per position, value and profit always on screen. */}
    <ul className="divide-y divide-border/60 lg:hidden">
      {items.map((h) => {
        const removable = h.provider === "manual" || h.provider === "import";
        return (
          <li key={h.id} className="px-4 py-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="stat-number font-semibold">{h.symbol}</span>
                  <span className="rounded border border-border px-1.5 text-[11px] text-muted-foreground">{ASSET_CLASS_LABEL[h.asset_class] ?? h.asset_class}</span>
                </div>
                <p className="truncate text-xs text-muted-foreground">{displayName(h.name)}, {displayName(h.platform)}</p>
              </div>
              <div className="shrink-0 text-right text-sm">
                <Money value={h.value_eur} />
                {h.pnl_eur !== null
                  ? <p className="text-xs"><Money value={h.pnl_eur} tone="auto" sign />{h.pnl_pct !== null && <span className="stat-number text-muted-foreground"> · {formatPct(h.pnl_pct)}</span>}</p>
                  : <p className="text-xs text-muted-foreground">{t("portfolio.noCost")}</p>}
              </div>
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="stat-number">
                {formatQuantity(h.quantity, 6)}{h.unit === "g" ? ` ${t("portfolio.grams")}` : ""} × {formatPrice(h.price, h.price_currency ?? "EUR")}
              </span>
              <span className="flex items-center gap-1">
                {h.change_24h_pct !== null && <ChangePill pct={h.change_24h_pct} suffix={t("portfolio.h24")} className="min-w-0 px-1.5 py-0.5" />}
                {removable && removeButton(h)}
              </span>
            </div>
          </li>
        );
      })}
    </ul>
    <div className="relative hidden overflow-x-auto modern-scrollbar lg:block">
      <table className="w-full min-w-[760px] text-sm">
        <thead>
          <tr className="border-b border-border text-left text-muted-foreground">
            <th scope="col" className="px-4 py-2.5 font-medium">{t("portfolio.asset")}</th>
            <th scope="col" className="px-2 py-2.5 text-right font-medium">{t("portfolio.quantity")}</th>
            <th scope="col" className="px-2 py-2.5 text-right font-medium">{t("portfolio.price")}</th>
            <th scope="col" className="px-2 py-2.5 text-right font-medium">{t("portfolio.valueCol")}</th>
            <th scope="col" className="px-2 py-2.5 text-right font-medium">{t("portfolio.profit")}</th>
            <th scope="col" className="w-10 px-2 py-2.5"><span className="sr-only">{t("portfolio.actions")}</span></th>
          </tr>
        </thead>
        <tbody>
          {items.map((h) => {
            const removable = h.provider === "manual" || h.provider === "import";
            return (
              <tr key={h.id} className="border-b border-border/60 last:border-0">
                <td className="px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <span className="stat-number font-semibold">{h.symbol}</span>
                    <span className="rounded border border-border px-1.5 text-[11px] text-muted-foreground">{ASSET_CLASS_LABEL[h.asset_class] ?? h.asset_class}</span>
                  </div>
                  <p className="max-w-[16rem] truncate text-xs text-muted-foreground">{displayName(h.name)}, {displayName(h.platform)}</p>
                </td>
                <td className="px-2 py-2.5 text-right stat-number">{formatQuantity(h.quantity, 6)}{h.unit === "g" ? ` ${t("portfolio.grams")}` : ""}</td>
                <td className="whitespace-nowrap px-2 py-2.5 text-right">
                  <span className="stat-number">{formatPrice(h.price, h.price_currency ?? "EUR")}</span>
                  {h.change_24h_pct !== null && (
                    <div className="mt-1"><ChangePill pct={h.change_24h_pct} suffix={t("portfolio.h24")} className="min-w-0 px-1.5 py-0.5" /></div>
                  )}
                </td>
                <td className="px-2 py-2.5 text-right">
                  <Money value={h.value_eur} />
                  {h.value_currency && h.value_currency !== "EUR" && <p className="stat-number text-xs text-muted-foreground">{formatPrice(h.value, h.value_currency)}</p>}
                </td>
                <td className="px-2 py-2.5 text-right">
                  {h.pnl_eur !== null ? (
                    <>
                      <Money value={h.pnl_eur} tone="auto" sign />
                      {h.pnl_pct !== null && <p className="stat-number text-xs text-muted-foreground">{formatPct(h.pnl_pct)}</p>}
                    </>
                  ) : <span className="text-xs text-muted-foreground">{t("portfolio.noCost")}</span>}
                </td>
                <td className="px-2 py-2.5 text-right">
                  {removable && removeButton(h)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
    </>
  );
}

/** Every bought lot (Tavex orders, purchases typed in by hand, "done" months) with the price paid. */
function PurchasesPanel() {
  const q = useFinance<{ items: Purchase[] }>("portfolio.purchases");
  const del = useFinanceMutation("portfolio.delete_purchase");
  const { toast } = useToast();
  const items = q.data?.items ?? [];
  const unitLabel = (p: Purchase) => (p.unit === "g" ? ` ${t("portfolio.grams")}` : "");
  return (
    <Panel title={t("portfolio.purchases")} description={t("portfolio.purchasesText")} bodyClassName={items.length ? "p-0" : undefined}
      action={<Button asChild size="sm" variant="outline"><Link to="/import?kind=purchases"><Plus /> {t("portfolio.addPurchases")}</Link></Button>}>
      {q.isLoading ? <LoadingRows rows={3} /> : q.error ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : items.length ? (
        <>
        {/* Phones: one card per lot, what was paid always on screen. */}
        <ul className="divide-y divide-border/60 lg:hidden">
          {items.map((p) => (
            <li key={p.id} className="flex items-start justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="text-sm"><span className="stat-number font-semibold">{p.symbol}</span>
                  <span className="stat-number text-muted-foreground"> · {formatQuantity(p.quantity, 6)}{unitLabel(p)}</span></p>
                <p className="truncate text-xs text-muted-foreground">
                  <span className="stat-number">{formatDate(p.bought_at)}</span> · {displayName(p.platform)}, {p.ref ? t("portfolio.orderRef", { ref: p.ref }) : t(p.source === "tick" ? "portfolio.fromTick" : "portfolio.byHand")}
                </p>
              </div>
              <div className="flex shrink-0 items-start gap-1">
                <div className="text-right text-sm">
                  <Money value={p.total} currency={p.currency} />
                  <p className="text-xs"><Money value={p.unit_price} currency={p.currency} className="text-muted-foreground" /></p>
                </div>
                <ConfirmAction
                  trigger={<Button variant="ghost" size="icon" aria-label={t("portfolio.deletePurchase", { date: formatDate(p.bought_at) })}><Trash2 className="h-4 w-4" /></Button>}
                  title={t("portfolio.deletePurchaseTitle")} description={t("portfolio.deletePurchaseText")}
                  confirmLabel={t("common.delete")} pending={del.isPending}
                  onConfirm={() => del.mutate({ id: p.id }, {
                    onSuccess: () => toast({ title: t("portfolio.purchaseDeleted") }),
                    onError: (e) => toast({ title: t("portfolio.notRemoved"), description: e.message, variant: "destructive" }),
                  })} />
              </div>
            </li>
          ))}
        </ul>
        <div className="relative hidden overflow-x-auto modern-scrollbar lg:block">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-muted-foreground">
                <th scope="col" className="px-4 py-2.5 font-medium">{t("accounts.date")}</th>
                <th scope="col" className="px-2 py-2.5 font-medium">{t("portfolio.asset")}</th>
                <th scope="col" className="px-2 py-2.5 text-right font-medium">{t("portfolio.quantity")}</th>
                <th scope="col" className="px-2 py-2.5 text-right font-medium">{t("portfolio.paid")}</th>
                <th scope="col" className="px-2 py-2.5 text-right font-medium">{t("portfolio.paidPerUnit")}</th>
                <th scope="col" className="w-10 px-2 py-2.5"><span className="sr-only">{t("portfolio.actions")}</span></th>
              </tr>
            </thead>
            <tbody>
              {items.map((p) => (
                <tr key={p.id} className="border-b border-border/60 last:border-0">
                  <td className="whitespace-nowrap px-4 py-2.5">{formatDate(p.bought_at)}</td>
                  <td className="px-2 py-2.5">
                    <span className="stat-number font-semibold">{p.symbol}</span>
                    <p className="max-w-[16rem] truncate text-xs text-muted-foreground">
                      {displayName(p.platform)}, {p.ref ? t("portfolio.orderRef", { ref: p.ref }) : t(p.source === "tick" ? "portfolio.fromTick" : "portfolio.byHand")}
                    </p>
                  </td>
                  <td className="px-2 py-2.5 text-right stat-number">{formatQuantity(p.quantity, 6)}{unitLabel(p)}</td>
                  <td className="px-2 py-2.5 text-right"><Money value={p.total} currency={p.currency} /></td>
                  <td className="px-2 py-2.5 text-right"><Money value={p.unit_price} currency={p.currency} className="text-muted-foreground" /></td>
                  <td className="px-2 py-2.5 text-right">
                    <ConfirmAction
                      trigger={<Button variant="ghost" size="icon" aria-label={t("portfolio.deletePurchase", { date: formatDate(p.bought_at) })}><Trash2 className="h-4 w-4" /></Button>}
                      title={t("portfolio.deletePurchaseTitle")} description={t("portfolio.deletePurchaseText")}
                      confirmLabel={t("common.delete")} pending={del.isPending}
                      onConfirm={() => del.mutate({ id: p.id }, {
                        onSuccess: () => toast({ title: t("portfolio.purchaseDeleted") }),
                        onError: (e) => toast({ title: t("portfolio.notRemoved"), description: e.message, variant: "destructive" }),
                      })} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      ) : (
        <EmptyState icon={ReceiptText} title={t("portfolio.noPurchases")} text={t("portfolio.noPurchasesText")}
          action={<Button asChild variant="outline"><Link to="/import?kind=purchases"><FileUp /> {t("portfolio.addPurchases")}</Link></Button>} />
      )}
    </Panel>
  );
}

function IncomePanel({ q }: { q: ReturnType<typeof useFinance<InvestmentIncome>> }) {
  return (
    <Panel title={t("portfolio.income")} description={t("portfolio.last12")}>
      {q.isLoading ? <LoadingRows rows={3} /> : q.error || !q.data ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : q.data.items.length ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div>
            <p className="text-sm text-muted-foreground">{t("common.total")}</p>
            <Money value={q.data.total_eur} className="text-2xl" />
            <div className="mt-4">
              <SimpleBars label={t("portfolio.incomeByMonth")} data={q.data.by_month.map((m) => ({ label: m.period.slice(5) + "." + m.period.slice(2, 4), value: m.amount_eur }))} />
            </div>
          </div>
          <div className="max-h-80 overflow-y-auto modern-scrollbar">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-border text-left text-muted-foreground">
                <th scope="col" className="py-2 font-medium">{t("accounts.date")}</th><th scope="col" className="py-2 font-medium">{t("portfolio.asset")}</th><th scope="col" className="py-2 text-right font-medium">{t("accounts.amount")}</th>
              </tr></thead>
              <tbody>
                {q.data.items.map((i) => (
                  <tr key={i.id} className="border-b border-border/60">
                    <td className="py-2 stat-number text-muted-foreground">{formatDate(i.paid_at)}</td>
                    <td className="py-2">{i.symbol ?? "—"} <span className="text-xs text-muted-foreground">{i.kind === "interest" ? t("portfolio.interest") : t("portfolio.dividend")}, {displayName(i.platform)}</span></td>
                    <td className="py-2 text-right"><Money value={i.amount_eur} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <EmptyState icon={Coins} title={t("portfolio.noIncome")} text={t("portfolio.noIncomeText")}
          action={<Button asChild variant="outline"><Link to="/import?kind=holdings">{t("import.positionsCta")}</Link></Button>} />
      )}
    </Panel>
  );
}

// Metal names match the DB seeds (shown translated through displayName).
const PRESETS: Record<string, { asset_class: string; price_source: string; symbol?: string; price_symbol?: string; name?: string; unit?: string }> = {
  gold: { asset_class: "gold", price_source: "metals", symbol: "XAU", price_symbol: "XAU", name: "Злато (грам)", unit: "g" },
  silver: { asset_class: "silver", price_source: "metals", symbol: "XAG", price_symbol: "XAG", name: "Сребро (грам)", unit: "g" },
  crypto: { asset_class: "crypto", price_source: "coingecko" },
  stock: { asset_class: "stock", price_source: "twelvedata" },
  etf: { asset_class: "etf", price_source: "twelvedata" },
  other: { asset_class: "other", price_source: "manual" },
};

function AddAssetDialog() {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState("gold");
  const [f, setF] = useState({ symbol: "", name: "", price_symbol: "", quantity: "", avg_cost: "", price: "", note: "" });
  const save = useFinanceMutation("portfolio.manual_upsert");
  const { toast } = useToast();
  const preset = PRESETS[kind];
  const metal = preset.price_source === "metals";
  const num = (s: string) => (s.trim() ? parseNum(s) : null);
  const qtyErr = quantityError(f.quantity);
  const costErr = amountError(f.avg_cost);
  const priceErr = preset.price_source === "manual" ? amountError(f.price) : undefined;
  const valid = (num(f.quantity) ?? 0) > 0 && (metal || f.symbol.trim()) && (preset.price_source !== "manual" || num(f.price) !== null)
    && !qtyErr && !costErr && !priceErr;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    save.mutate({
      asset: {
        symbol: metal ? preset.symbol : f.symbol.trim().toUpperCase(),
        name: metal ? preset.name : f.name.trim() || f.symbol.trim().toUpperCase(),
        asset_class: preset.asset_class, currency: "EUR", price_source: preset.price_source,
        price_symbol: metal ? preset.price_symbol : f.price_symbol.trim() || null, unit: preset.unit ?? "unit",
      },
      quantity: num(f.quantity), avg_cost: num(f.avg_cost), cost_currency: "EUR",
      price: preset.price_source === "manual" ? num(f.price) : null, note: f.note.trim() || null,
    }, {
      onSuccess: () => { toast({ title: t("portfolio.added") }); setOpen(false); setF({ symbol: "", name: "", price_symbol: "", quantity: "", avg_cost: "", price: "", note: "" }); },
      onError: (err) => toast({ title: t("portfolio.notAdded"), description: err.message, variant: "destructive" }),
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm"><Plus /> {t("portfolio.addAsset")}</Button></DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("portfolio.manualAsset")}</DialogTitle>
          <DialogDescription>{t("portfolio.manualAssetText")}</DialogDescription>
        </DialogHeader>
        <form id="add-asset" className="grid gap-3" onSubmit={submit}>
          <Field id="as-kind" label={t("portfolio.kind")}>
            <NativeSelect id="as-kind" value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="gold">{t("portfolio.kindGold")}</option>
              <option value="silver">{t("portfolio.kindSilver")}</option>
              <option value="crypto">{t("portfolio.kindCrypto")}</option>
              <option value="stock">{t("portfolio.kindStock")}</option>
              <option value="etf">ETF</option>
              <option value="other">{t("portfolio.kindOther")}</option>
            </NativeSelect>
          </Field>
          {!metal && (
            <div className="grid grid-cols-2 gap-3">
              <Field id="as-symbol" label={t("portfolio.symbol")} required><Input id="as-symbol" value={f.symbol} maxLength={30} onChange={(e) => setF({ ...f, symbol: e.target.value })} placeholder={kind === "crypto" ? "SOL" : "AAPL"} /></Field>
              <Field id="as-name" label={t("portfolio.name")}><Input id="as-name" value={f.name} maxLength={120} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
            </div>
          )}
          {(kind === "crypto" || kind === "stock" || kind === "etf") && (
            <Field id="as-psym" label={kind === "crypto" ? "CoinGecko ID" : t("portfolio.twelveSymbol")}
              hint={kind === "crypto" ? t("portfolio.coingeckoHint") : t("portfolio.twelveHint")}>
              <Input id="as-psym" value={f.price_symbol} maxLength={60} onChange={(e) => setF({ ...f, price_symbol: e.target.value })} />
            </Field>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field id="as-qty" label={metal ? t("portfolio.qtyGrams") : t("portfolio.quantity")} required hint={metal ? t("portfolio.ounceHint") : undefined} error={qtyErr}>
              <Input id="as-qty" inputMode="decimal" value={f.quantity} {...invalidProps("as-qty", qtyErr)} onChange={(e) => setF({ ...f, quantity: e.target.value })} />
            </Field>
            <Field id="as-cost" label={metal ? t("portfolio.costPerGram") : t("portfolio.avgCost")} error={costErr}>
              <Input id="as-cost" inputMode="decimal" value={f.avg_cost} {...invalidProps("as-cost", costErr)} onChange={(e) => setF({ ...f, avg_cost: e.target.value })} />
            </Field>
          </div>
          {preset.price_source === "manual" && (
            <Field id="as-price" label={t("portfolio.currentPrice")} required error={priceErr}><Input id="as-price" inputMode="decimal" value={f.price} {...invalidProps("as-price", priceErr)} onChange={(e) => setF({ ...f, price: e.target.value })} /></Field>
          )}
          <Field id="as-note" label={t("portfolio.note")} hint={t("portfolio.noteHint")}>
            <Input id="as-note" value={f.note} maxLength={500} onChange={(e) => setF({ ...f, note: e.target.value })} />
          </Field>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
          <Button type="submit" form="add-asset" disabled={!valid || save.isPending}>{save.isPending && <Loader2 className="animate-spin" />}{t("portfolio.addTheAsset")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default Portfolio;
